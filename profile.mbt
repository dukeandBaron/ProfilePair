///|
/// State codes: 0 = within tolerance, 1 = outside, 2 = missing.
/// An unreferenced sample has no state, even if it has an output.
#derive(ToJson)
pub(all) struct Record {
  line : String
  seq : Int32
  before : Int32?
  after : Int32?
  error_a : Double?
  error_b : Double?
  output_a : Bool
  output_b : Bool
}

///|
/// A missing run never crosses a line boundary. Endpoints are inclusive.
#derive(ToJson)
pub(all) struct Gap {
  line : String
  first : Int32
  last : Int32
  side : String
}

///|
/// The nine cells are stored row-major, before x after.
/// P95 uses the same referenced, non-missing pairs for both methods.
#derive(ToJson)
pub(all) struct Stats {
  line : String
  count : Int32
  unknown : Int32
  orphan_a : Int32
  orphan_b : Int32
  cells : Array[Int32]
  p95_a : Double?
  p95_b : Double?
  longest_a : Int32
  longest_b : Int32
  bad_delta : Int32
  missing_delta : Int32
  crossing : Double?
}

///|
#derive(ToJson)
pub(all) struct Report {
  coverage_check : String
  tolerance : Double
  total : Stats
  by_line : Array[Stats]
  gaps : Array[Gap]
  records : Array[Record]
}

///|
pub suberror InputError {
  Invalid(Int32, String)
}

///|
/// Only decimal input with <= 6 fractional places. Staying below 1000
/// guarantees that even the difference of two scaled values fits Int32.
fn scaled(text : String, row : Int32, field : String) -> Int32 raise InputError {
  let mut num = 0
  let mut neg = false
  let mut point = false
  let mut frac = 0
  let mut digits = 0
  let mut i = 0
  for ch in text.to_array() {
    if i == 0 && (ch == '-' || ch == '+') {
      neg = ch == '-'
    } else if ch == '.' && !point {
      point = true
    } else if ch >= '0' && ch <= '9' {
      digits += 1
      if point {
        frac += 1
      }
      if frac > 6 || (!point && num >= 100) {
        raise Invalid(row, field + ": precision or range")
      }
      num = num * 10 + ch.to_int() - 48
    } else {
      raise Invalid(row, field + ": decimal required")
    }
    i += 1
  }
  if digits == 0 {
    raise Invalid(row, field + ": empty number")
  }
  while frac < 6 {
    num *= 10
    frac += 1
  }
  if neg {
    -num
  } else {
    num
  }
}

///|
fn reading(s : String, row : Int32, field : String) -> Int32? raise InputError {
  if s == "" {
    None
  } else {
    Some(scaled(s, row, field))
  }
}

///|
fn index_of_sample(s : String, row : Int32) -> Int32 raise InputError {
  if s.length() == 0 || s.length() > 8 {
    raise Invalid(row, "seq: 1-8 digits")
  }
  let mut n = 0
  for ch in s.to_array() {
    if ch < '0' || ch > '9' {
      raise Invalid(row, "seq: digits only")
    }
    n = n * 10 + ch.to_int() - 48
  }
  n
}

///|
fn classify(truth : Int32?, value : Int32?, limit : Int32) -> (Int32?, Double?) {
  match (truth, value) {
    (None, _) => (None, None)
    (Some(_), None) => (Some(2), None)
    (Some(t), Some(v)) => {
      let d = (t - v).abs()
      (Some(if d > limit { 1 } else { 0 }), Some(d.to_double() / 1000000.0))
    }
  }
}

///|
/// Upper order statistic, no interpolation: zero-based ceil(.95*(n-1)).
fn upper95(xs : Array[Double]) -> Double? {
  if xs.length() == 0 {
    return None
  }
  xs.sort()
  Some(xs[(95 * (xs.length() - 1) + 99) / 100])
}

///|
fn summary(
  rows : Array[Record],
  line : String,
  start : Int32,
  end : Int32,
  intervals : Array[Gap],
  save : Bool,
) -> Stats {
  let cells : Array[Int32] = Array::make(9, 0)
  let va : Array[Double] = []
  let vb : Array[Double] = []
  let mut unknown = 0
  let mut orphan_a = 0
  let mut orphan_b = 0
  let mut longest_a = 0
  let mut longest_b = 0
  let mut ga = 0
  let mut gb = 0
  for i = start; i < end; i = i + 1 {
    let r = rows[i]
    match (r.before, r.after) {
      (Some(a), Some(b)) => cells[a * 3 + b] += 1
      _ => {
        unknown += 1
        if r.output_a {
          orphan_a += 1
        }
        if r.output_b {
          orphan_b += 1
        }
      }
    }
    match (r.error_a, r.error_b) {
      (Some(a), Some(b)) => {
        va.push(a)
        vb.push(b)
      }
      _ => ()
    }
    let boundary = i + 1 == end || rows[i + 1].line != r.line
    if !r.output_a {
      ga += 1
      if ga > longest_a {
        longest_a = ga
      }
      if boundary || rows[i + 1].output_a {
        if save {
          intervals.push({
            line: r.line,
            first: r.seq + 1 - ga,
            last: r.seq,
            side: "before",
          })
        }
        ga = 0
      }
    }
    if !r.output_b {
      gb += 1
      if gb > longest_b {
        longest_b = gb
      }
      if boundary || rows[i + 1].output_b {
        if save {
          intervals.push({
            line: r.line,
            first: r.seq + 1 - gb,
            last: r.seq,
            side: "after",
          })
        }
        gb = 0
      }
    }
  }
  let bad_delta = cells[1] + cells[7] - cells[3] - cells[5]
  let missing_delta = cells[2] + cells[5] - cells[6] - cells[7]
  let crossing = if missing_delta == 0 {
    None
  } else {
    let weight = (0.0 - bad_delta.to_double()) / missing_delta.to_double()
    if weight < 0.0 {
      None
    } else {
      Some(weight)
    }
  }
  {
    line,
    bad_delta,
    missing_delta,
    crossing,
    count: end - start,
    unknown,
    orphan_a,
    orphan_b,
    cells,
    p95_a: upper95(va),
    p95_b: upper95(vb),
    longest_a,
    longest_b,
  }
}

///|
/// Compare only the supplied rows. This cannot establish acquisition coverage.
pub fn audit(source : String, threshold : String) -> Report raise InputError {
  compare_batch(source, threshold, None)
}

///|
/// Reject a mismatched or malformed reference manifest before scoring.
pub fn audit_checked(
  source : String,
  threshold : String,
  manifest : String,
) -> Report raise InputError {
  compare_batch(source, threshold, Some(manifest))
}

///|
fn compare_batch(
  source : String,
  threshold : String,
  plan : String?,
) -> Report raise InputError {
  let limit = scaled(threshold.trim().to_owned(), 0, "tolerance")
  if limit < 0 {
    raise Invalid(0, "negative tolerance")
  }
  let samples = decode(source, false)
  let coverage_check = match plan {
    Some(manifest) => {
      verify_input(samples, manifest)
      "matched"
    }
    None => "unverified"
  }
  let rows : Array[Record] = []
  let groups : Array[Stats] = []
  let gaps : Array[Gap] = []
  let mut start = 0
  let mut line = ""
  for v in samples {
    if v.id != line {
      if line != "" {
        groups.push(summary(rows, line, start, rows.length(), gaps, true))
      }
      start = rows.length()
      line = v.id
    }
    let (seq, truth, old, now) = (v.seq, v.truth, v.old, v.now)
    let (before, error_a) = classify(truth, old, limit)
    let (after, error_b) = classify(truth, now, limit)
    rows.push({
      line,
      seq,
      before,
      after,
      error_a,
      error_b,
      output_a: old is Some(_),
      output_b: now is Some(_),
    })
  }
  groups.push(summary(rows, line, start, rows.length(), gaps, true))
  let total = summary(rows, "", 0, rows.length(), gaps, false)
  {
    coverage_check,
    tolerance: limit.to_double() / 1000000.0,
    total,
    by_line: groups,
    gaps,
    records: rows,
  }
}

///|
/// Lightweight JSON entry point; errors contain no measurements or labels.
pub fn analyze_text(source : String, threshold : String) -> String {
  json_result(source, threshold, None)
}

///|
/// Checked JSON entry point. An empty manifest is an error, never a fallback.
pub fn analyze_checked(
  source : String,
  threshold : String,
  manifest : String,
) -> String {
  json_result(source, threshold, Some(manifest))
}

///|
fn json_result(source : String, threshold : String, plan : String?) -> String {
  let report = compare_batch(source, threshold, plan) catch {
    Invalid(n, msg) =>
      return @json.to_json({ "error": "row " + n.to_string() + ": " + msg }).stringify()
  }
  @json.to_json(report).stringify()
}
