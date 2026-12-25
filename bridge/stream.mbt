///|
#export_name("start_rollup")
pub fn start_rollup(threshold : String) -> @pp.Rollup {
  @pp.start_rollup(threshold)
}

///|
#export_name("push_rollup")
pub fn push_rollup(acc : @pp.Rollup, block : String, plan : String) -> String {
  @pp.push_rollup(acc, block, plan)
}

///|
#export_name("rewind_rollup")
pub fn rewind_rollup(acc : @pp.Rollup) -> String {
  @pp.rewind_rollup(acc)
}

///|
#export_name("finish_rollup")
pub fn finish_rollup(acc : @pp.Rollup) -> String {
  @pp.finish_rollup(acc)
}
