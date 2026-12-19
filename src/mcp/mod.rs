//! The chat agent authors the content. This provider only reads the selected
//! course project or turns a structured request into a local, importable ZIP.
use super::{MANIFEST, Study, asset_path, fail};
use openidea_plugin::{Error, Invocation, McpProvider, host};
use serde_json::{Value, json};
use std::{
    collections::HashSet,
    io::{Cursor, Write},
};
use zip::{CompressionMethod, ZipWriter, write::SimpleFileOptions};

const MAX_MEDIA: usize = 12 * 1024 * 1024;
type Result<T> = std::result::Result<T, Error>;

fn string(v: &Value, max: usize) -> Result<&str> {
    v.as_str()
        .filter(|s| !s.trim().is_empty() && !s.contains('\0') && s.encode_utf16().count() <= max)
        .ok_or_else(|| fail(&format!("Expected non-empty text up to {max} UTF-16 units")))
}
fn list(v: &Value) -> Result<&[Value]> {
    v.as_array()
        .map(Vec::as_slice)
        .ok_or_else(|| fail("Invalid course list"))
}
fn project_data(
    tool: &str,
    args: &Value,
    mut read: impl FnMut(&str) -> Result<String>,
) -> Result<Value> {
    let text = read(MANIFEST)?;
    if text.len() > 4 * 1024 * 1024 {
        return Err(fail("Course manifest exceeds 4 MiB"));
    }
    let pkg: Value = serde_json::from_str(text.trim_start_matches('\u{feff}'))
        .map_err(|_| fail("Invalid course JSON"))?;
    if pkg["format"] != "atlas.course" || pkg["schemaVersion"] != 1 {
        return Err(fail("Expected atlas.course v1"));
    }
    let mut outline = Vec::new();
    let mut count = 0;
    for stage in list(&pkg["stages"])? {
        let stage_title = string(&stage["title"], 80)?;
        let mut rows = Vec::new();
        for lesson in list(&stage["lessons"])? {
            count += 1;
            if count > 500 {
                return Err(fail("Too many lessons"));
            }
            let mut result = json!({"id":string(&lesson["id"],96)?,"title":string(&lesson["title"],90)?,"minutes":lesson["minutes"].as_u64()});
            if tool == "read_lesson" && result["id"] == args["lessonId"] {
                let public;
                let lesson = if pkg["projectVersion"] == 2 {
                    let path = string(&lesson["lessonPath"], 300)?;
                    if !super::is_lesson_record(path) || !path.starts_with("lessons/") {
                        return Err(fail("Expected a public lesson file"));
                    }
                    let text = read(path)?;
                    if text.len() > 4 * 1024 * 1024 {
                        return Err(fail("Lesson file exceeds 4 MiB"));
                    }
                    public = serde_json::from_str::<Value>(text.trim_start_matches('\u{feff}'))
                        .map_err(|_| fail("Invalid lesson file"))?;
                    if public["id"] != lesson["id"] {
                        return Err(fail("Wrong lesson ID"));
                    }
                    &public
                } else {
                    lesson
                };
                let mut sections = vec![];
                let mut length = 0;
                for s in list(&lesson["sections"])? {
                    let body = match (s.get("body"), s.get("path")) {
                        (Some(v), None) => string(v, 3900)?.to_owned(),
                        (None, Some(v)) => {
                            let path = asset_path(MANIFEST, string(v, 300)?, false)?;
                            read(&path)?
                        }
                        _ => return Err(fail("A section needs either body or path")),
                    };
                    let units = body.encode_utf16().count();
                    length += units;
                    if units > 3900 || length > 26000 || sections.len() >= 60 {
                        return Err(fail("Lesson text too long"));
                    }
                    sections.push(json!({"title":string(&s["title"],80)?,"type":string(&s["type"],16)?,"body":body}));
                }
                result["sections"] = json!(sections);
                result["objectives"] = json!(
                    list(&lesson["objectives"])?
                        .iter()
                        .filter_map(Value::as_str)
                        .take(10)
                        .collect::<Vec<_>>()
                );
                result["questions"] = json!(
                    list(&lesson["exercises"])?
                        .iter()
                        .filter_map(|e| e["prompt"].as_str())
                        .take(40)
                        .collect::<Vec<_>>()
                );
                return Ok(result);
            }
            rows.push(result);
        }
        outline.push(json!({"stage":stage_title,"lessons":rows}));
    }
    if tool == "read_lesson" {
        return Err(fail("Unknown lessonId. Use course_outline first."));
    }
    Ok(json!({"title":string(&pkg["title"],100)?,"stages":outline,"lessonCount":count}))
}

fn exercise(e: &mut Value, student: bool) -> Result<()> {
    string(&e["prompt"], 1800)?;
    if e["type"] == "choice" {
        let options = list(&e["options"])?;
        let choices = options
            .iter()
            .map(|o| string(o, 900).map(str::trim))
            .collect::<Result<HashSet<_>>>()?;
        if !(2..=6).contains(&options.len()) || choices.len() != options.len() {
            return Err(fail("Choice requires 2–6 distinct options"));
        }
        if !student
            && e["answer"]
                .as_u64()
                .is_none_or(|n| n >= options.len() as u64)
        {
            return Err(fail("Choice answer must be a valid zero-based index"));
        }
    } else {
        if e.get("options").is_some() {
            return Err(fail("Only choice exercises have options"));
        }
        if !student {
            string(&e["answer"], 6000)?;
        }
    }
    if student {
        let fields = e.as_object_mut().ok_or_else(|| fail("Invalid exercise"))?;
        fields.remove("answer");
        fields.remove("explanation");
    } else {
        string(&e["explanation"], 2000)?;
    }
    Ok(())
}

fn add(zip: &mut ZipWriter<Cursor<Vec<u8>>>, name: &str, data: &[u8]) -> Result<()> {
    let options = SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
    zip.start_file(name, options)
        .map_err(|_| fail("Invalid ZIP entry"))?;
    zip.write_all(data)
        .map_err(|_| fail("Failed to write ZIP entry"))
}

fn media_path(m: &Value) -> Result<&str> {
    let path = string(&m["path"], 300)?;
    asset_path(MANIFEST, path, true)?;
    let ext = path
        .rsplit('.')
        .next()
        .unwrap_or_default()
        .to_ascii_lowercase();
    let valid = match m["type"].as_str() {
        Some("image") => matches!(
            ext.as_str(),
            "jpg" | "jpeg" | "png" | "gif" | "webp" | "avif"
        ),
        Some("video") => matches!(ext.as_str(), "mp4" | "webm" | "ogv"),
        Some("audio") => matches!(ext.as_str(), "mp3" | "wav" | "m4a" | "ogg" | "webm"),
        _ => false,
    };
    if !valid
        || path.contains(['?', '#', '<', '>', '|', '"', '*'])
        || path.chars().any(char::is_control)
        || path.split('/').any(|part| {
            let stem = part
                .split('.')
                .next()
                .unwrap_or_default()
                .to_ascii_lowercase();
            matches!(stem.as_str(), "prn" | "con" | "aux" | "nul")
                || matches!(
                    stem.as_bytes(),
                    [b'c', b'o', b'm', b'1'..=b'9'] | [b'l', b'p', b't', b'1'..=b'9']
                )
        })
    {
        return Err(fail("Invalid media type or file name"));
    }
    Ok(path)
}

// OpenIDEA validates all tool arguments against our closed JSON schemas before
// dispatch. Check cross-field constraints and the importer's UTF-16 limits here.
fn build(
    mut course: Value,
    mut read_media: impl FnMut(&str) -> Result<Vec<u8>>,
) -> Result<(Vec<u8>, usize)> {
    let student = course["edition"] == "student";
    string(&course["title"], 100)?;
    string(&course["description"], 600)?;
    string(&course["subject"], 80)?;
    if course.get("version").is_none() {
        course["version"] = json!("1.0.0")
    }
    string(&course["version"], 32)?;
    course["format"] = json!("atlas.course");
    course["schemaVersion"] = json!(1);
    course["projectVersion"] = json!(2);
    let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
    let mut titles = HashSet::new();
    let mut media = std::collections::BTreeMap::new();
    let mut count = 0;
    let mut entries = 3;
    for (i, stage) in course["stages"]
        .as_array_mut()
        .ok_or_else(|| fail("Missing stages"))?
        .iter_mut()
        .enumerate()
    {
        if !titles.insert(string(&stage["title"], 80)?.trim().to_owned()) {
            return Err(fail("Duplicate stage title"));
        }
        stage["id"] = json!(format!("stage-{}", i + 1));
        for (j, l) in stage["lessons"]
            .as_array_mut()
            .ok_or_else(|| fail("Missing lessons"))?
            .iter_mut()
            .enumerate()
        {
            count += 1;
            if count > 500 {
                return Err(fail("Maximum 500 lessons"));
            }
            l["id"] = json!(format!("lesson-{}-{}", i + 1, j + 1));
            if l.get("minutes").is_none() {
                l["minutes"] = json!(20)
            }
            string(&l["title"], 90)?;
            for v in list(&l["objectives"])? {
                string(v, 350)?;
            }
            let mut length = 0;
            for (k, s) in l["sections"]
                .as_array_mut()
                .ok_or_else(|| fail("Missing sections"))?
                .iter_mut()
                .enumerate()
            {
                entries += 1;
                if s.get("type").is_none() {
                    s["type"] = json!("text")
                }
                string(&s["title"], 80)?;
                let body = string(&s["body"], 3900)?;
                length += body.encode_utf16().count();
                if length > 26000 {
                    return Err(fail("Lesson exceeds 26000 UTF-16 units"));
                }
                let ext = if s["type"] == "code" { "txt" } else { "md" };
                let path = format!("lessons/{:02}/{:02}/{:02}.{ext}", i + 1, j + 1, k + 1);
                add(&mut zip, &path, body.as_bytes())?;
                s.as_object_mut().unwrap().remove("body");
                s["path"] = json!(path);
            }
            for e in l["exercises"]
                .as_array_mut()
                .ok_or_else(|| fail("Missing exercises"))?
            {
                exercise(e, student)?;
            }
            if l.get("media").is_none() {
                l["media"] = json!([])
            }
            for m in list(&l["media"])? {
                string(&m["title"], 120)?;
                if let Some(t) = m.get("transcript") {
                    string(t, 30000)?;
                }
                let path = media_path(m)?;
                let (stored, uses) = media
                    .entry(path.to_lowercase())
                    .or_insert_with(|| (path.to_owned(), 0u64));
                if stored != path {
                    return Err(fail("Media paths collide on case-insensitive filesystems"));
                }
                *uses += 1;
            }
            let id = string(&l["id"], 96)?.to_owned();
            let lesson_path = format!("lessons/{id}.oilesson");
            let mut reference =
                json!({"id":id,"title":l["title"],"minutes":l["minutes"],"lessonPath":lesson_path});
            let mut answers = json!({});
            for (n, section) in l["sections"].as_array_mut().unwrap().iter_mut().enumerate() {
                section["key"] = json!(format!("s{}", n + 1));
            }
            for (n, ex) in l["exercises"]
                .as_array_mut()
                .unwrap()
                .iter_mut()
                .enumerate()
            {
                let key = format!("q{}", n + 1);
                ex["key"] = json!(key);
                if !student {
                    let obj = ex.as_object_mut().unwrap();
                    answers[key] = json!({"answer":obj.remove("answer"),"explanation":obj.remove("explanation")});
                }
            }
            if !student {
                let file = format!("teaching/{id}.oiteach");
                let teacher = json!({"id":id,"speakerNotes":{},"answers":answers});
                add(&mut zip, &file, teacher.to_string().as_bytes())?;
                reference["teachingPath"] = json!(file);
                entries += 1;
            }
            l.as_object_mut().unwrap().remove("title");
            l.as_object_mut().unwrap().remove("minutes");
            add(&mut zip, &lesson_path, l.to_string().as_bytes())?;
            entries += 1;
            *l = reference;
        }
    }
    if entries + media.len() > 4096 {
        return Err(fail("Too many ZIP entries"));
    }
    let mut bytes = 0;
    let mut expanded = 0;
    for (path, uses) in media.values() {
        let data = read_media(path)?;
        bytes += data.len();
        if bytes > MAX_MEDIA || data.is_empty() {
            return Err(fail("Media must be non-empty and total at most 12 MiB"));
        }
        expanded += uses * data.len() as u64;
        if expanded > 32 * 1024 * 1024 {
            return Err(fail("Too many repeated media references"));
        }
        add(&mut zip, path, &data)?;
    }
    let manifest = serde_json::to_vec_pretty(&course).map_err(|_| fail("Invalid manifest"))?;
    add(&mut zip, MANIFEST, &manifest)?;
    add(&mut zip,"README.md","学习工坊 · Learning Workshop\n导入课程 → 选择课程文件。解压后双击 course.oicourse 编辑课程。\nImport this ZIP directly or unpack and open course.oicourse.\n".as_bytes())?;
    add(
        &mut zip,
        "media/README.md",
        b"Optional local audio and video files.\n",
    )?;
    let data = zip
        .finish()
        .map_err(|_| fail("Failed to finish ZIP"))?
        .into_inner();
    Ok((data, count))
}

impl McpProvider for Study {
    fn call(&mut self, tool: &str, arguments: &str, ctx: &Invocation) -> Result<String> {
        let args: Value = serde_json::from_str(arguments).map_err(|_| fail("Invalid arguments"))?;
        match tool {
            "create_package" => {
                let slug = string(&args["id"], 48)?.to_owned();
                if slug == "constructor"
                    || !slug.bytes().all(|c| {
                        c.is_ascii_lowercase() || c.is_ascii_digit() || matches!(c, b'-' | b'_')
                    })
                {
                    return Err(fail("Invalid course id"));
                }
                let edition = if args["edition"] == "student" {
                    "student"
                } else {
                    "full"
                };
                let (bytes, count) = build(args, |path| {
                    ctx.project()
                        .ok_or_else(|| fail("Open a course project"))?
                        .read_bytes(path)
                })?;
                let base = host::fs::plugin_dir()?;
                for n in 1..=9999 {
                    let path = format!("{base}/course-{slug}-{n}.zip");
                    match host::fs::stat(&path) {
                        Ok(_) => continue,
                        Err(Error::NotFound(_)) => {}
                        Err(e) => return Err(e),
                    }
                    host::fs::write_bytes(&path, &bytes)?;
                    return Ok(json!({
                        "path": path, "bytes": bytes.len(), "lessons": count, "edition": edition,
                        "published": false,
                        "import": "学习工坊 → 导入课程 → 选择课程文件 / Import course → Choose course file",
                        "storage": "Plugin data directory. Copy the ZIP elsewhere before uninstalling."
                    }).to_string());
                }
                Err(fail("Choose a new course id"))
            }
            "course_outline" | "read_lesson" => {
                let project = ctx.project().ok_or_else(|| fail("Open a course project"))?;
                let data = project_data(tool, &args, |p| project.read_file(p))?;
                let encoded = data.to_string();
                if encoded.len() > 256 * 1024 {
                    return Err(fail("Course response too large"));
                }
                Ok(encoded)
            }
            _ => Err(Error::NotFound(tool.to_string())),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn fixture() -> Value {
        serde_json::from_str(include_str!("../../tests/mcp-course.json")).unwrap()
    }

    #[test]
    fn reject_broken_courses_before_loading_media() {
        let mut course = fixture();
        course["stages"][0]["lessons"][0]["exercises"][0]["answer"] = json!(2);
        assert!(build(course, |_| panic!("invalid choice")).is_err());
        let mut course = fixture();
        course["stages"][1]["title"] = course["stages"][0]["title"].clone();
        assert!(build(course, |_| panic!("duplicate stage")).is_err());
        for path in [
            "media/../test.wav",
            "media/file.mp4",
            "media/con.wav",
            "https://example.org/a.wav",
            "media/x\\a.wav",
        ] {
            let mut course = fixture();
            course["stages"][0]["lessons"][0]["media"][0]["path"] = json!(path);
            assert!(build(course, |_| panic!("invalid path")).is_err());
        }
    }

    #[test]
    fn read_only_selected_lesson_text_and_questions() {
        let mut course = fixture();
        course["format"] = json!("atlas.course");
        course["schemaVersion"] = json!(1);
        let lesson = &mut course["stages"][0]["lessons"][0];
        lesson["id"] = json!("intro");
        lesson["sections"][0] =
            json!({"type":"reading","title":"Intro","path":"lessons/lesson.md"});
        let mut reads = vec![];
        let data = project_data("read_lesson", &json!({"lessonId":"intro"}), |p| {
            reads.push(p.to_owned());
            Ok(if p == MANIFEST {
                course.to_string()
            } else {
                "external text".into()
            })
        })
        .unwrap();
        assert_eq!(reads, [MANIFEST, "lessons/lesson.md"]);
        assert_eq!(data["sections"][0]["body"], "external text");
        assert_eq!(data["questions"].as_array().unwrap().len(), 1);
        for field in ["media", "answer", "explanation", "exercises"] {
            assert!(data.get(field).is_none())
        }
    }

    // Exercise the actual JS importer with node tests/mcp.mjs after cargo test.
    #[test]
    fn export_import_fixtures() {
        let output = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("target/mcp-tests");
        fs::create_dir_all(&output).unwrap();
        for tag in ["full", "student"] {
            let mut course = fixture();
            if tag == "student" {
                course["edition"] = json!(tag)
            }
            let (zip, n) =
                build(course, |path| Ok(fs::read(format!("docs/{path}")).unwrap())).unwrap();
            let path = output.join(format!("{tag}.zip"));
            fs::write(&path, &zip).unwrap();
            fs::write(
                output.join(format!("{tag}.json")),
                json!({"path":path,"bytes":zip.len(),"lessons":n,"published":false}).to_string(),
            )
            .unwrap();
        }
        let mut plain = fixture();
        for stage in plain["stages"].as_array_mut().unwrap() {
            stage["lessons"][0].as_object_mut().unwrap().remove("media");
        }
        assert_eq!(
            build(plain, |_| panic!("text courses need no media access"))
                .unwrap()
                .1,
            2
        );
    }
}
