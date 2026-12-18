// A complete two-crate workspace, also compiled by the offline checks.
export const macroFiles = Object.entries({
"Cargo.toml":'[workspace]\nmembers = ["teaching", "example"]\nresolver = "3"',
"teaching/Cargo.toml":'[package]\nname = "teaching"\nversion = "0.1.0"\nedition = "2024"\n\n[lib]\nproc-macro = true',
"teaching/src/lib.rs":`use proc_macro::{TokenStream, TokenTree, Group, Delimiter, Punct, Spacing, Literal};

#[proc_macro]
pub fn double(input: TokenStream) -> TokenStream {
    [
        TokenTree::Group(Group::new(Delimiter::Parenthesis, input)),
        TokenTree::Punct(Punct::new('*', Spacing::Alone)),
        TokenTree::Literal(Literal::i32_unsuffixed(2)),
    ].into_iter().collect()
}

// Intentionally accept only a private unit struct without attributes or generics.
#[proc_macro_derive(Marker)]
pub fn marker(input: TokenStream) -> TokenStream {
    let tokens: Vec<_> = input.into_iter().collect();
    if let [TokenTree::Ident(keyword), TokenTree::Ident(name), TokenTree::Punct(end)] = &tokens[..] {
        if keyword.to_string() == "struct" && end.as_char() == ';' {
            return format!("impl Marker for {name} {{}}").parse().unwrap();
        }
    }
    r#"compile_error!("expected struct Name;");"#.parse().unwrap()
}

#[proc_macro_attribute]
pub fn with_label(args: TokenStream, mut item: TokenStream) -> TokenStream {
    if !args.is_empty() {
        return r#"compile_error!("with_label takes no arguments");"#.parse().unwrap();
    }
    let label: TokenStream = r#"fn label() -> &'static str { "demo" }"#.parse().unwrap();
    item.extend(label);
    item
}`,
"example/Cargo.toml":'[package]\nname = "example"\nversion = "0.1.0"\nedition = "2024"\n\n[dependencies]\nteaching = { path = "../teaching" }',
"example/src/main.rs":`use teaching::{double, Marker, with_label};
trait Marker {}
#[derive(Marker)]
struct Lesson;
fn accepts<T: Marker>(_: T) {}
#[with_label]
fn score() -> i32 { double!(2 + 3) }
fn main() {
    accepts(Lesson);
    assert_eq!(score(), 10);
    assert_eq!(label(), "demo");
    println!("{}: {}", label(), score());
}`
}).map(([path,content])=>({path,content}));
