///|
test "missing run carries over a block boundary but never across lines" {
  let s = start_rollup("0.3")
  for _pass in 0..<2 {
    if _pass == 1 {
      assert_eq(rewind_rollup(s), "")
    }
    assert_eq(push_rollup(s, "A,8,0,,1", "A,8,0"), "")
    assert_eq(push_rollup(s, "A,9,0,,\nB,0,0,,", "A,9,0\nB,0,0"), "")
  }
  assert_true(finish_rollup(s).contains("\"longest_a\":2"))
  assert_true(finish_rollup(s).contains("error"))
}

///|
test "fail closed on a cross-block skip" {
  let s = start_rollup("0")
  assert_eq(push_rollup(s, "A,1,0,,", "A,1,0"), "")
  assert_true(push_rollup(s, "A,3,0,,", "A,3,0") != "")
  assert_true(rewind_rollup(s) != "")
  assert_true(finish_rollup(s).contains("error"))
}

///|
test "two pass exact order statistic" {
  let s = start_rollup("0")
  let rows = "A,0,0,0.065535,0.065536\nA,1,-999,999,999"
  let plan = "A,0,0\nA,1,-999"
  assert_eq(push_rollup(s, rows, plan), "")
  assert_eq(rewind_rollup(s), "")
  assert_eq(push_rollup(s, rows, plan), "")
  assert_true(finish_rollup(s).contains("\"p95_a\":1998"))
}
