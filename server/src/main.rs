//! Study relay. Bind to loopback behind TLS or explicitly select a trusted LAN interface.
use axum::{
    Json, Router,
    extract::{DefaultBodyLimit, Path, State},
    http::StatusCode,
    response::Html,
    routing::{get, post},
};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use sqlx::{Row, SqlitePool, sqlite::SqlitePoolOptions};
use std::{
    collections::{HashMap, VecDeque},
    env,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};
use uuid::Uuid;

type Failure = (StatusCode, Json<Value>);
type Reply = Result<Json<Value>, Failure>;
fn fail(status: StatusCode, msg: &str) -> Failure {
    (status, Json(json!({"error":msg})))
}
fn bad() -> Failure {
    fail(StatusCode::BAD_REQUEST, "参数或课程格式错误")
}
fn denied() -> Failure {
    fail(
        StatusCode::FORBIDDEN,
        "教室码或课程码无效、未到开放时间、已过期或权限不足",
    )
}
fn db(e: sqlx::Error) -> Failure {
    eprintln!("database: {e}");
    fail(StatusCode::INTERNAL_SERVER_ERROR, "数据库操作失败")
}
fn field<'a>(v: &'a Value, k: &str, max: usize) -> Result<&'a str, Failure> {
    v[k].as_str()
        .filter(|s| !s.trim().is_empty() && s.len() <= max)
        .ok_or_else(bad)
}
fn hash(s: &str) -> String {
    format!("{:x}", Sha256::digest(s.as_bytes()))
}
fn uid() -> String {
    Uuid::new_v4().simple().to_string()
}
fn digest(v: &Value) -> Result<&str, Failure> {
    field(v, "hash", 64).and_then(|s| {
        if s.len() == 64 && s.bytes().all(|c| c.is_ascii_hexdigit()) {
            Ok(s)
        } else {
            Err(bad())
        }
    })
}
fn part(v: &Value) -> Result<i64, Failure> {
    v["part"]
        .as_i64()
        .filter(|n| (0..512).contains(n))
        .ok_or_else(bad)
}
#[derive(Clone)]
struct App {
    pool: SqlitePool,
    pass: Arc<String>,
    peers: Arc<Mutex<HashMap<(String, String), Peer>>>,
}
struct Peer {
    owner: String,
    seen: Instant,
    has: Vec<String>,
    inbox: VecDeque<Value>,
}
fn signal(app: &App, code: &str, identity: &str, p: &Value) -> Reply {
    let id = field(p, "peer", 64)?.to_owned();
    let mut peers = app.peers.lock().unwrap();
    peers.retain(|_, peer| peer.seen.elapsed() < Duration::from_secs(22));
    let key = (code.to_owned(), id.clone());
    if peers.len() >= 4096 && !peers.contains_key(&key) {
        return Err(bad());
    }
    let me = peers.entry(key).or_insert_with(|| Peer {
        owner: identity.into(),
        seen: Instant::now(),
        has: vec![],
        inbox: VecDeque::new(),
    });
    if me.owner != identity {
        return Err(denied());
    }
    me.seen = Instant::now();
    if p["op"] == "poll" {
        me.has = p["has"]
            .as_array()
            .ok_or_else(bad)?
            .iter()
            .take(64)
            .filter_map(|x| x.as_str().filter(|s| s.len() == 64).map(str::to_owned))
            .collect();
        let messages: Vec<_> = me.inbox.drain(..).collect();
        let list: Vec<_> = peers
            .iter()
            .filter(|((room, k), _)| room == code && k != &id)
            .take(100)
            .map(|((_, k), peer)| json!({"id":k,"has":peer.has}))
            .collect();
        return Ok(Json(json!({"peers":list,"messages":messages})));
    }
    let to = field(p, "to", 64)?;
    let msg = &p["signal"];
    if msg.to_string().len() > 24000
        || !matches!(msg["type"].as_str(), Some("request" | "offer" | "answer"))
    {
        return Err(bad());
    }
    let dest = peers
        .get_mut(&(code.to_owned(), to.to_owned()))
        .ok_or_else(denied)?;
    if dest.inbox.len() >= 16 {
        return Err(bad());
    }
    dest.inbox.push_back(json!({"from":id,"signal":msg}));
    Ok(Json(json!({})))
}

async fn api(State(app): State<App>, Path(op): Path<String>, Json(p): Json<Value>) -> Reply {
    let conn = &app.pool;
    if op == "create" || op == "join" {
        let name = field(&p, "name", 120)?;
        let owner = op == "create";
        let mut tx = conn.begin().await.map_err(db)?;
        let mut scope = String::new();
        let code = if owner {
            if hash(field(&p, "key", 256)?) != *app.pass {
                return Err(denied());
            }
            let code = uid()[..10].to_uppercase();
            sqlx::query(
                "INSERT INTO rooms(code,title,invite,expires) VALUES(?,?,?,unixepoch()+86400)",
            )
            .bind(&code)
            .bind(field(&p, "title", 180)?)
            .bind(format!("J{}", uid()[..10].to_uppercase()))
            .execute(&mut *tx)
            .await
            .map_err(db)?;
            code
        } else {
            let invite = field(&p, "code", 20)?.trim().to_uppercase();
            if invite.starts_with('K') {
                scope = invite;
                sqlx::query_scalar::<_,String>("SELECT room FROM published WHERE invite=? AND starts<=unixepoch() AND unixepoch()<ends").bind(&scope).fetch_optional(&mut *tx).await.map_err(db)?.ok_or_else(denied)?
            } else {
                sqlx::query_scalar::<_, String>(
                    "SELECT code FROM rooms WHERE invite=? AND expires>unixepoch()",
                )
                .bind(invite)
                .fetch_optional(&mut *tx)
                .await
                .map_err(db)?
                .ok_or_else(denied)?
            }
        };
        let title: String = sqlx::query_scalar("SELECT title FROM rooms WHERE code=? AND active=1")
            .bind(&code)
            .fetch_optional(&mut *tx)
            .await
            .map_err(db)?
            .ok_or_else(denied)?;
        let token = uid() + &uid();
        sqlx::query("INSERT INTO members(token,room,name,teacher,scope) VALUES(?,?,?,?,?)")
            .bind(hash(&token))
            .bind(&code)
            .bind(name)
            .bind(owner)
            .bind(&scope)
            .execute(&mut *tx)
            .await
            .map_err(db)?;
        tx.commit().await.map_err(db)?;
        return Ok(Json(
            json!({"token":token,"code":code,"title":title,"scope":scope,"teacher":owner,"name":name}),
        ));
    }
    let code = field(&p, "code", 10)?;
    let who = hash(field(&p, "token", 64)?);
    let member=sqlx::query("SELECT teacher,name,scope,invite,expires,unixepoch() AS now FROM members m JOIN rooms r ON m.room=r.code WHERE r.code=? AND active=1 AND token=? AND (scope='' OR EXISTS(SELECT 1 FROM published pub WHERE pub.room=m.room AND pub.invite=m.scope AND pub.starts<=unixepoch() AND unixepoch()<pub.ends))")
  .bind(code).bind(&who).fetch_optional(conn).await.map_err(db)?.ok_or_else(denied)?;
    let teacher: bool = member.get("teacher");
    if matches!(
        op.as_str(),
        "rotate" | "probe" | "upload" | "publish" | "grade" | "close" | "withdraw"
    ) && !teacher
    {
        return Err(denied());
    }

    let scope: String = member.get("scope");
    let now: i64 = member.get("now");
    if matches!(
        op.as_str(),
        "get" | "submit" | "signal" | "access" | "authorize" | "redeem"
    ) {
        let h = digest(&p)?;
        let allowed:i64=sqlx::query_scalar("SELECT count(*) FROM published WHERE room=? AND hash=? AND (?='' OR invite=?) AND starts<=unixepoch() AND unixepoch()<ends").bind(code).bind(h).bind(&scope).bind(&scope).fetch_one(conn).await.map_err(db)?;
        if allowed == 0 {
            return Err(denied());
        }
    }

    // A membership identifies saved work. Only a current J/K code authorizes retrieval.
    let invite = if teacher {
        member.get::<String, _>("invite")
    } else {
        p["invite"]
            .as_str()
            .unwrap_or("")
            .trim()
            .to_ascii_uppercase()
    };
    if !teacher
        && matches!(
            op.as_str(),
            "list" | "submit" | "access" | "get" | "signal" | "authorize" | "redeem"
        )
    {
        let valid = if scope.is_empty() {
            invite == member.get::<String, _>("invite") && now < member.get::<i64, _>("expires")
        } else {
            invite == scope
        };
        if !valid {
            return Err(fail(
                StatusCode::FORBIDDEN,
                "请使用有效教室码或本课程的课程码重新进入",
            ));
        }
    }
    match op.as_str() {
        "authorize" | "redeem" => {
            let h = digest(&p)?;
            let caller = field(&p, "caller", 64)?;
            let callee = field(&p, "callee", 64)?;
            let session = field(&p, "session", 64)?;
            let group = format!("{code}/{h}");
            let (receiver, sender) = {
                let peers = app.peers.lock().unwrap();
                let get = |id: &str| {
                    peers
                        .get(&(group.clone(), id.to_owned()))
                        .filter(|v| v.seen.elapsed() < Duration::from_secs(22))
                        .ok_or_else(denied)
                };
                let a = get(caller)?;
                let b = get(callee)?;
                if caller == callee || !b.has.iter().any(|k| k == h) {
                    return Err(denied());
                }
                (a.owner.clone(), b.owner.clone())
            };
            if op == "authorize" {
                if receiver != who {
                    return Err(denied());
                }
                sqlx::query("DELETE FROM grants WHERE expires<=unixepoch()")
                    .execute(conn)
                    .await
                    .map_err(db)?;
                let ticket = uid();
                let n=sqlx::query("INSERT INTO grants SELECT ?,room,hash,invite,?,?,?,?,?,?,min(ends,unixepoch()+20) FROM published WHERE room=? AND hash=? AND starts<=unixepoch() AND unixepoch()<ends AND (SELECT count(*) FROM grants WHERE receiver=?)<8")
             .bind(hash(&ticket)).bind(&receiver).bind(&sender).bind(caller).bind(callee).bind(session).bind(&invite).bind(code).bind(h).bind(&receiver)
             .execute(conn).await.map_err(db)?.rows_affected();
                if n != 1 {
                    return Err(denied());
                }
                return Ok(Json(json!({"ticket":ticket})));
            }
            if sender != who {
                return Err(denied());
            }
            // Consume once, checking the receiver's original admission and the publication again.
            let n=sqlx::query("DELETE FROM grants WHERE ticket=? AND room=? AND hash=? AND receiver=? AND sender=? AND caller=? AND callee=? AND session=? AND expires>unixepoch()
            AND EXISTS(SELECT 1 FROM published p JOIN rooms r ON r.code=p.room JOIN members m ON m.room=r.code
              WHERE m.token=grants.receiver AND p.room=grants.room AND p.hash=grants.hash AND r.active=1 AND p.invite=grants.publication
              AND p.starts<=unixepoch() AND unixepoch()<p.ends
              AND (m.teacher=1 OR (m.scope='' AND r.invite=grants.invite AND unixepoch()<r.expires)
                   OR (m.scope=p.invite AND p.invite=grants.invite)))")
           .bind(hash(field(&p,"ticket",64)?)).bind(code).bind(h).bind(receiver).bind(sender).bind(caller).bind(callee).bind(session).execute(conn).await.map_err(db)?.rows_affected();
            if n != 1 {
                return Err(denied());
            }
            return Ok(Json(json!({"allowed":true})));
        }
        "signal" => return signal(&app, &format!("{code}/{}", digest(&p)?), &who, &p),
        "access" => return Ok(Json(json!({"now":now,"allowed":true}))),
        "rotate" => {
            sqlx::query("UPDATE rooms SET invite=?,expires=unixepoch()+86400 WHERE code=?")
                .bind(format!("J{}", uid()[..10].to_uppercase()))
                .bind(code)
                .execute(conn)
                .await
                .map_err(db)?;
        }

        "list" => {
            let items=sqlx::query("SELECT b.hash,b.title,b.parts,b.bytes,r.invite,r.starts,r.ends FROM published r JOIN books b ON b.hash=r.hash WHERE r.room=? AND (? OR ((?='' OR r.invite=?) AND r.starts<=unixepoch() AND unixepoch()<r.ends)) ORDER BY r.rowid DESC").bind(code).bind(teacher).bind(&scope).bind(&scope).fetch_all(conn).await.map_err(db)?;
            let rows:Vec<_>=items.iter().map(|r|json!({"hash":r.get::<String,_>(0),"title":r.get::<String,_>(1),"parts":r.get::<i64,_>(2),"bytes":r.get::<i64,_>(3),"invite":if teacher{r.get::<String,_>(4)}else{String::new()},"starts":r.get::<i64,_>(5),"ends":r.get::<i64,_>(6)})).collect();
            let work=sqlx::query("SELECT id,name,body,feedback FROM work WHERE room=? AND (? OR owner=?) ORDER BY rowid DESC LIMIT 100").bind(code).bind(teacher).bind(&who).fetch_all(conn).await.map_err(db)?;
            let tasks:Vec<_>=work.iter().map(|r|json!({"id":r.get::<String,_>(0),"name":r.get::<String,_>(1),"body":r.get::<String,_>(2),"feedback":r.get::<String,_>(3)})).collect();
            return Ok(Json(
                json!({"now":now,"invite":if teacher{member.get::<String,_>("invite")}else{String::new()},"expires":member.get::<i64,_>("expires"),"courses":rows,"work":tasks}),
            ));
        }
        "probe" => {
            let exists: i64 = sqlx::query_scalar("SELECT count(*) FROM books WHERE hash=?")
                .bind(digest(&p)?)
                .fetch_one(conn)
                .await
                .map_err(db)?;
            return Ok(Json(json!({"known":exists>0})));
        }
        "upload" => {
            let data = field(&p, "data", 600000)?;
            sqlx::query("INSERT OR REPLACE INTO chunks(room,hash,part,data) VALUES(?,?,?,?)")
                .bind(code)
                .bind(digest(&p)?)
                .bind(part(&p)?)
                .bind(data)
                .execute(conn)
                .await
                .map_err(db)?;
        }
        "publish" => {
            let h = digest(&p)?;
            let mut tx = conn.begin().await.map_err(db)?;
            let exists: i64 = sqlx::query_scalar("SELECT count(*) FROM books WHERE hash=?")
                .bind(h)
                .fetch_one(&mut *tx)
                .await
                .map_err(db)?;
            if exists == 0 {
                let bytes:i64=sqlx::query_scalar("SELECT coalesce(sum(length(CAST(data AS blob))),0) FROM chunks WHERE room=? AND hash=?").bind(code).bind(h).fetch_one(&mut *tx).await.map_err(db)?;
                if !(1..=50331648).contains(&bytes) {
                    return Err(bad());
                }
                let parts: Vec<String> = sqlx::query_scalar(
                    "SELECT data FROM chunks WHERE room=? AND hash=? ORDER BY part",
                )
                .bind(code)
                .bind(h)
                .fetch_all(&mut *tx)
                .await
                .map_err(db)?;
                let text = parts.concat();
                if hash(&text) != h {
                    return Err(fail(StatusCode::CONFLICT, "分片不完整，请重试发布"));
                }
                let package: Value = serde_json::from_str(&text).map_err(|_| bad())?;
                validate_student(&package)?;
                sqlx::query("INSERT INTO books(hash,title,parts,bytes) VALUES(?,?,?,?)")
                    .bind(h)
                    .bind(field(&package, "title", 400)?)
                    .bind(parts.len() as i64)
                    .bind(bytes)
                    .execute(&mut *tx)
                    .await
                    .map_err(db)?;
                for (i, chunk) in parts.iter().enumerate() {
                    sqlx::query("INSERT INTO content(hash,part,data) VALUES(?,?,?)")
                        .bind(h)
                        .bind(i as i64)
                        .bind(chunk)
                        .execute(&mut *tx)
                        .await
                        .map_err(db)?;
                }
            }
            sqlx::query("DELETE FROM chunks WHERE room=? AND hash=?")
                .bind(code)
                .bind(h)
                .execute(&mut *tx)
                .await
                .map_err(db)?;
            let start = p["starts"].as_i64().unwrap_or(now);
            let end = p["ends"]
                .as_i64()
                .filter(|n| *n > now && *n > start && *n < 253402300800)
                .ok_or_else(bad)?;
            sqlx::query("INSERT INTO published(room,hash,invite,starts,ends) VALUES(?,?,?,?,?) ON CONFLICT(room,hash) DO UPDATE SET starts=excluded.starts,ends=excluded.ends")
.bind(code).bind(h).bind(format!("K{}",uid()[..12].to_uppercase())).bind(start).bind(end).execute(&mut *tx).await.map_err(db)?;
            tx.commit().await.map_err(db)?;
        }
        "get" => {
            let data:String=sqlx::query_scalar("SELECT data FROM content c JOIN published r ON c.hash=r.hash WHERE r.room=? AND c.hash=? AND part=?")
    .bind(code).bind(digest(&p)?).bind(part(&p)?).fetch_optional(conn).await.map_err(db)?.ok_or_else(denied)?;
            return Ok(Json(json!({"data":data})));
        }
        "withdraw" => {
            sqlx::query("DELETE FROM published WHERE room=? AND hash=?")
                .bind(code)
                .bind(digest(&p)?)
                .execute(conn)
                .await
                .map_err(db)?;
        }
        "submit" => {
            if teacher {
                return Err(denied());
            }
            let h = digest(&p)?;
            let body = field(&p, "body", 24000)?;
            let rows=sqlx::query("INSERT INTO work(id,room,owner,name,body) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM published WHERE room=? AND hash=?)")
    .bind(uid()).bind(code).bind(&who).bind(member.get::<String,_>("name")).bind(body).bind(code).bind(h).execute(conn).await.map_err(db)?.rows_affected();
            if rows == 0 {
                return Err(denied());
            }
        }
        "grade" => {
            let n = sqlx::query("UPDATE work SET feedback=? WHERE id=? AND room=?")
                .bind(field(&p, "feedback", 6000)?)
                .bind(field(&p, "id", 40)?)
                .bind(code)
                .execute(conn)
                .await
                .map_err(db)?
                .rows_affected();
            if n == 0 {
                return Err(denied());
            }
        }
        "close" => {
            sqlx::query("UPDATE rooms SET active=0 WHERE code=?")
                .bind(code)
                .execute(conn)
                .await
                .map_err(db)?;
        }
        _ => return Err(bad()),
    }
    Ok(Json(json!({"ok":true})))
}
fn validate_student(p: &Value) -> Result<(), Failure> {
    if p["format"] != "atlas.course" || p["schemaVersion"] != 1 || p["edition"] != "student" {
        return Err(bad());
    }
    let stages = p["stages"]
        .as_array()
        .filter(|v| !v.is_empty())
        .ok_or_else(bad)?;
    for stage in stages {
        for l in stage["lessons"]
            .as_array()
            .filter(|v| !v.is_empty())
            .ok_or_else(bad)?
        {
            for e in l["exercises"].as_array().ok_or_else(bad)? {
                if e.get("answer").is_some() || e.get("explanation").is_some() {
                    return Err(bad());
                }
            }
        }
    }
    Ok(())
}

async fn sample_asset(
    Path(file): Path<String>,
) -> Result<impl axum::response::IntoResponse, StatusCode> {
    let data: &[u8] = match file.as_str() {
        "test.mp3.js" => include_bytes!("../../web/samples/test.mp3.js"),
        "test1.mp4.js" => include_bytes!("../../web/samples/test1.mp4.js"),
        "test2.mp4.js" => include_bytes!("../../web/samples/test2.mp4.js"),
        _ => return Err(StatusCode::NOT_FOUND),
    };
    Ok(([("content-type", "text/javascript")], data))
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let key =
        env::var("STUDY_TEACHER_KEY").map_err(|_| "Set STUDY_TEACHER_KEY (16+ characters)")?;
    if key.trim().len() < 16 {
        return Err("STUDY_TEACHER_KEY too short".into());
    }
    let addr = env::var("STUDY_BIND").unwrap_or("127.0.0.1:7860".into());
    let pool = SqlitePoolOptions::new()
        .max_connections(6)
        .connect(&env::var("STUDY_DB").unwrap_or("sqlite://study.db?mode=rwc".into()))
        .await?;
    sqlx::raw_sql(include_str!("schema.sql"))
        .execute(&pool)
        .await?;
    let app = Router::new()
        .route(
            "/",
            get(|| async { Html(include_str!("../../web/study.html")) }),
        )
        .route("/samples/{file}", get(sample_asset))
        .route("/health", get(|| async { "ok" }))
        .route("/api/v1/{op}", post(api))
        .layer(DefaultBodyLimit::max(2 * 1024 * 1024))
        .with_state(App {
            pool,
            pass: Arc::new(hash(&key)),
            peers: Default::default(),
        });
    let listener = tokio::net::TcpListener::bind(&addr).await?;
    println!("Study relay {}", listener.local_addr()?);
    axum::serve(listener, app)
        .with_graceful_shutdown(async {
            let _ = tokio::signal::ctrl_c().await;
        })
        .await?;
    Ok(())
}
