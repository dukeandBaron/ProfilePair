///|
let head : String = "line,seq,truth,before,after\n"

///|
fn expect_error(body : String, tol : String) -> Unit raise {
  assert_true(analyze_text(head + body, tol).has_prefix("{\"error\":"))
}

///|
test "zero, decimal equality and CRLF" {
  let r = audit(
    "\u{feff}line,seq,truth,before,after\r\nS,1,0.1,0.4,-0.2\r\nS,2,0,0,0.300001\r\n",
    ".3",
  )
  assert_eq(r.total.cells, [1, 1, 0, 0, 0, 0, 0, 0, 0])
  assert_eq(r.total.p95_a, Some(0.3))
}

///|
test "all nine transitions" {
  let r = audit(
    head +
    "A,1,0,0,0\nA,2,0,0,2\nA,3,0,0,\nA,4,0,2,0\nA,5,0,2,2\nA,6,0,2,\nA,7,0,,0\nA,8,0,,2\nA,9,0,,",
    "1",
  )
  assert_eq(r.total.cells, [1, 1, 1, 1, 1, 1, 1, 1, 1])
  assert_eq(r.total.longest_a, 3)
  assert_eq(r.total.longest_b, 1)
}

///|
test "runs stop at the line boundary" {
  let r = audit(head + "A,7,1,,\nA,8,1,,\nB,1,2,,\nB,2,2,2,", "0")
  assert_eq(r.total.longest_a, 2)
  assert_eq(r.total.longest_b, 2)
  assert_eq(r.gaps.length(), 4)
  assert_eq(r.gaps[0].first, 7)
  assert_eq(r.gaps[0].last, 8)
  assert_eq(r.by_line[1].cells[2], 1)
}

///|
test "missing truth does not enter accuracy statistics" {
  let r = audit(head + "V,1,,1,\nV,2,,2,2", "1")
  assert_eq(r.total.unknown, 2)
  assert_eq(r.total.orphan_a, 2)
  assert_eq(r.total.orphan_b, 1)
  assert_eq(r.total.p95_b, None)
  assert_eq(r.total.cells, [0, 0, 0, 0, 0, 0, 0, 0, 0])
}

///|
test "unpaired extremes cannot change paired p95" {
  let r = audit(
    head + "A,1,0,-999.999999,\nA,2,0,0.01,0.02\nA,3,0,,999.999999",
    "0",
  )
  assert_eq(r.total.p95_a, Some(0.01))
  assert_eq(r.total.p95_b, Some(0.02))
}

///|
test "all missing and no paired values" {
  let r = audit(head + "q,0,0,,", "0")
  assert_eq(r.total.cells[8], 1)
  assert_eq(r.total.p95_a, None)
  assert_eq(r.total.longest_b, 1)
}

///|
test "upper quantile counts isolated worst in 20" {
  let xs = Array::make(20, 0.0)
  xs[0] = 9.0
  assert_eq(upper95(xs), Some(9.0))
  xs.push(0.0)
  assert_eq(upper95(xs), Some(0.0))
}

///|
test "reject missing / reordered positions or re-opened lines" {
  for id in ["1", "0", "3", "-2", "abc"] {
    expect_error("A,1,0,0,0\nA," + id + ",0,1,2", "1")
  }
  expect_error("A,0,0,0,0\nB,0,0,0,0\nA,1,1,1,1", "1")
}

///|
test "reject invalid numbers even if reference is missing" {
  for
    bad in [
      ".", "-", "+", "NaN", "inf", "1e-3", "1000", "-1000.0", "0.0000001", "1.2.3",
      "=2",
    ] {
    expect_error("A,0,,1," + bad, "0")
  }
  expect_error("A,0,0,0,0", "-1")
}

///|
test "invalid schemas do not count as zero observations" {
  expect_error("", "1")
  expect_error(",0,0,0,0", "1")
  expect_error("A,1,2,3", "1")
  expect_error("A,1,2,3,4,5", "1")
  assert_true(analyze_text("wrong\nA,0,2,3,4", "1").has_prefix("{\"error\":"))
}

///|
test "signed boundaries and largest difference" {
  let r = audit(head + "试验,012,999.999999,-999.999999,0", "999.999999")
  assert_eq(r.total.cells[3], 1)
  assert_eq(r.total.p95_a, Some(1999.999998))
}

///|
test "cost crossing: one bad becomes missing and one fixed" {
  let r = audit(head + "x,1,0,5,0\nx,2,0,-2,", "1")
  assert_eq(r.total.bad_delta, -2)
  assert_eq(r.total.missing_delta, 1)
  assert_eq(r.total.crossing, Some(2.0))
  let q = audit(head + "b,1,0,0,3", "1")
  assert_eq(q.total.crossing, None)
}

///|
test "a missing reference must not charge a repair" {
  let r = audit(head + "x,1,,0,\nx,2,1,1,1", "1")
  assert_eq(r.total.missing_delta, 0)
  assert_eq(r.total.longest_b, 1)
  assert_eq(r.total.crossing, None)
}
