///|
/// Render the ordinary report for an unverified input sequence.
#export_name("analyze_text")
pub fn run(source : String, threshold : String) -> String {
  @pp.analyze_text(source, threshold)
}

///|
/// Require the reference sequence before allowing statistics.
#export_name("analyze_checked")
pub fn checked(
  source : String,
  threshold : String,
  manifest : String,
) -> String {
  @pp.analyze_checked(source, threshold, manifest)
}
