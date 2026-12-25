///|
/// Two-pass summary for long, manifest-backed runs. Keep one state per input.
/// A host must supply the same bytes on both passes; see long.mjs.
pub struct Rollup {
  text : String
  mut phase : Int32
  mut count : Int32
  mut first_count : Int32
  mut line : String
  mut previous : Int32
  seen : Map[String, Bool]
  cells : Array[Int32]
  mut unknown : Int32
  mut orphan_a : Int32
  mut orphan_b : Int32
  mut run_a : Int32
  mut run_b : Int32
  mut max_a : Int32
  mut max_b : Int32
  mut pairs : Int32
  mut a : Array[Int32]
  mut b : Array[Int32]
  mut high_a : Int32
  mut high_b : Int32
  mut rank_a : Int32
  mut rank_b : Int32
}

///|
/// A count-only output. No per-position readings or line identifiers.
#derive(ToJson)
priv struct CompactReport {
  coverage_check : String
  tolerance : Double
  lines : Int32
  paired : Int32
  total : Stats
}

///|
/// Create a fresh accumulator. The tolerance is validated on the first block.
pub fn start_rollup(threshold : String) -> Rollup {
  {
    text: threshold,
    phase: 1,
    count: 0,
    first_count: 0,
    line: "",
    previous: -1,
    seen: Map([]),
    cells: Array::make(9, 0),
    unknown: 0,
    orphan_a: 0,
    orphan_b: 0,
    run_a: 0,
    run_b: 0,
    max_a: 0,
    max_b: 0,
    pairs: 0,
    a: Array::make(32768, 0),
    b: Array::make(32768, 0),
    high_a: 0,
    high_b: 0,
    rank_a: 0,
    rank_b: 0,
  }
}

///|
fn step_rollup(
  acc : Rollup,
  block : String,
  plan : String,
) -> Unit raise InputError {
  if acc.phase != 1 && acc.phase != 2 {
    raise Invalid(0, "closed rollup")
  }
  let limit = scaled(acc.text.trim().to_owned(), 0, "tolerance")
  if limit < 0 {
    raise Invalid(0, "negative tolerance")
  }
  let rows = decode("line,seq,truth,before,after\n" + block, false)
  if rows.length() > 1000 {
    raise Invalid(0, "at most 1000 rows per block")
  }
  verify_input(rows, "line,seq,truth\n" + plan)
  for v in rows {
    let pos = acc.count + 1
    if pos > 5000000 {
      raise Invalid(pos, "long row limit")
    }
    if v.id != acc.line {
      if acc.seen.contains(v.id) {
        raise Invalid(pos, "non-contiguous line")
      }
      if acc.seen.length() >= 10000 {
        raise Invalid(pos, "long line count limit")
      }
      acc.seen[v.id] = true
      acc.line = v.id
      acc.run_a = 0
      acc.run_b = 0
    } else if v.seq != acc.previous + 1 {
      raise Invalid(pos, "sequence discontinuity across blocks")
    }
    acc.previous = v.seq
    acc.count = pos
    if acc.phase == 1 {
      let (x, _) = classify(v.truth, v.old, limit)
      let (y, _) = classify(v.truth, v.now, limit)
      match (x, y) {
        (Some(a), Some(b)) => acc.cells[3 * a + b] += 1
        _ => {
          acc.unknown += 1
          if v.old is Some(_) {
            acc.orphan_a += 1
          }
          if v.now is Some(_) {
            acc.orphan_b += 1
          }
        }
      }
      acc.run_a = if v.old is None { acc.run_a + 1 } else { 0 }
      acc.run_b = if v.now is None { acc.run_b + 1 } else { 0 }
      if acc.run_a > acc.max_a {
        acc.max_a = acc.run_a
      }
      if acc.run_b > acc.max_b {
        acc.max_b = acc.run_b
      }
    }
    match (v.truth, v.old, v.now) {
      (Some(t), Some(a), Some(b)) => {
        let da = (t - a).abs()
        let db = (t - b).abs()
        if acc.phase == 1 {
          acc.pairs += 1
          acc.a[da / 65536] += 1
          acc.b[db / 65536] += 1
        } else {
          if da / 65536 == acc.high_a {
            acc.a[da % 65536] += 1
          }
          if db / 65536 == acc.high_b {
            acc.b[db % 65536] += 1
          }
        }
      }
      _ => ()
    }
  }
}

///|
/// Pass row bodies without headers. Empty success string; errors permanently close this state.
pub fn push_rollup(acc : Rollup, block : String, plan : String) -> String {
  step_rollup(acc, block, plan) catch {
    Invalid(n, why) => {
      acc.phase = -1
      return "row or block index " + n.to_string() + ": " + why
    }
  }
  ""
}

///|
// Find the bucket containing a zero-based order statistic and its offset.
fn locate(bins : Array[Int32], rank : Int32) -> (Int32, Int32) {
  let mut left = rank
  for k, n in bins {
    if left < n {
      return (k, left)
    }
    left -= n
  }
  (-1, -1)
}

///|
/// Switch from the upper 15 bits to the lower 16 bits of absolute error.
pub fn rewind_rollup(acc : Rollup) -> String {
  if acc.phase != 1 || acc.count == 0 {
    acc.phase = -1
    return "invalid or empty first pass"
  }
  if acc.pairs > 0 {
    let n = acc.pairs - 1
    let target = n - n / 20
    let (a, ra) = locate(acc.a, target)
    let (b, rb) = locate(acc.b, target)
    acc.high_a = a
    acc.high_b = b
    acc.rank_a = ra
    acc.rank_b = rb
  }
  acc.a = Array::make(65536, 0)
  acc.b = Array::make(65536, 0)
  acc.first_count = acc.count
  acc.count = 0
  acc.previous = -1
  acc.seen.clear()
  acc.line = ""
  acc.phase = 2
  ""
}

///|
/// The caller must compare the full input digests before consuming this result.
pub fn finish_rollup(acc : Rollup) -> String {
  if acc.phase != 2 || acc.count != acc.first_count {
    acc.phase = -1
    return "{\"error\":\"incomplete second pass\"}"
  }
  acc.phase = 3
  let tol = scaled(acc.text.trim().to_owned(), 0, "tolerance") catch {
    Invalid(_, _) => return "{\"error\":\"invalid tolerance\"}"
  }
  let mut p95_a = None
  let mut p95_b = None
  if acc.pairs > 0 {
    let (a, _) = locate(acc.a, acc.rank_a)
    let (b, _) = locate(acc.b, acc.rank_b)
    if a < 0 || b < 0 {
      return "{\"error\":\"inconsistent rank\"}"
    }
    p95_a = Some((acc.high_a * 65536 + a).to_double() / 1000000.0)
    p95_b = Some((acc.high_b * 65536 + b).to_double() / 1000000.0)
  }
  let c = acc.cells
  let bad = c[1] + c[7] - c[3] - c[5]
  let missing = c[2] + c[5] - c[6] - c[7]
  let crossing = if missing == 0 {
    None
  } else {
    let w = (0.0 - bad.to_double()) / missing.to_double()
    if w < 0.0 {
      None
    } else {
      Some(w)
    }
  }
  let total : Stats = {
    line: "",
    count: acc.count,
    unknown: acc.unknown,
    orphan_a: acc.orphan_a,
    orphan_b: acc.orphan_b,
    cells: c,
    p95_a,
    p95_b,
    longest_a: acc.max_a,
    longest_b: acc.max_b,
    bad_delta: bad,
    missing_delta: missing,
    crossing,
  }
  let out : CompactReport = {
    coverage_check: "matched",
    tolerance: tol.to_double() / 1000000.0,
    lines: acc.seen.length(),
    paired: acc.pairs,
    total,
  }
  @json.to_json(out).stringify()
}
