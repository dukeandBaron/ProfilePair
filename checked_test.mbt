///|
// Black-box tests exercise the public API as a downstream package.
let capture = "line,seq,truth\nA,0,0\nA,1,1\nB,5,\n"

///|
let batch = "line,seq,truth,before,after\n"

///|
let sample = "A,0,0,0.4,0\nA,1,1,1,\nB,5,,0,0\n"

///|
fn rejected(body : String, plan : String) -> Unit raise {
  let text = @profilepair.analyze_checked(batch + body, "0.30", plan)
  assert_true(text.contains("\"error\""))
  assert_false(text.contains("\"total\""))
}

///|
test "checked inputs keep zero, blank and unreferenced output distinct" {
  let r = @profilepair.audit_checked(batch + sample, ".3", capture)
  assert_eq(r.coverage_check, "matched")
  assert_eq(r.total.count, 3)
  assert_eq(r.total.unknown, 1)
  assert_eq(r.total.orphan_b, 1)
  assert_eq(r.total.cells, [0, 0, 1, 1, 0, 0, 0, 0, 0])
  assert_eq(r.total.crossing, Some(1.0))
  assert_eq(
    @profilepair.audit(batch + sample, ".3").coverage_check,
    "unverified",
  )
}

///|
test "prefix truncation passes ordinary mode only" {
  let fewer = "A,1,1,1,\nB,5,,0,0\n"
  assert_eq(@profilepair.audit(batch + fewer, ".3").total.count, 2)
  rejected(fewer, capture)
}

///|
test "missing tail and missing entire scan" {
  rejected("A,0,0,0,0\nA,1,1,1,1", capture)
  rejected("B,5,,0,0", capture)
  rejected("A,0,0,0,0\nB,5,,0,0", capture)
}

///|
test "same count, different IDs or order" {
  rejected("A,0,0,0,0\nA,1,1,1,1\nC,5,,0,0", capture)
  rejected("B,5,,0,0\nA,0,0,0,0\nA,1,1,1,1", capture)
  rejected("A,0,0,0,0\nA,1,1,1,1\nB,6,,0,0", capture)
}

///|
test "silent reference drift cannot erase an error" {
  rejected("A,0,0.000001,0.4,0\nA,1,1,1,\nB,5,,0,0", capture)
  rejected("A,0,,0.4,0\nA,1,1,1,\nB,5,,0,0", capture)
  rejected("A,0,0,0.4,0\nA,1,1,1,\nB,5,0,0,0", capture)
}

///|
test "numeric equality is independent of formatting" {
  let manifest = "\u{feff}line,seq,truth\r\nA,00,-0.00\r\nA,01,+1.000000\r\nB,05,\r\n"
  let ok = @profilepair.audit_checked(batch + sample, "0.300", manifest)
  assert_eq(ok.coverage_check, "matched")
}

///|
test "empty plan never downgrades to unchecked" {
  rejected(sample, "")
  rejected(sample, "line,seq,truth")
  rejected(sample, "line,seq,truth\nA,0,0\nA,0,1\nB,5,")
  rejected(sample, batch + sample)
}

///|
test "extra, invalid and duplicate rows" {
  rejected(sample + "B,6,1,1,1", capture)
  rejected(sample + "B,5,,0,0", capture)
  rejected(sample, "line,seq,truth\nA,0,0\nA,1,1\nB,5,NaN")
}

///|
test "compare paired measurements" {
  let report = @profilepair.audit_checked(
    "line,seq,truth,before,after\nA,0,0.1,0.4,0.5", "0.30", "line,seq,truth\nA,0,0.1",
  )
  assert_eq(report.total.cells[1], 1)
}
