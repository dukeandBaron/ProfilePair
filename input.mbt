///|
// Decimal values are stored as integer millionths, including the reference.
priv struct Reading {
  id : String
  seq : Int32
  truth : Int32?
  old : Int32?
  now : Int32?
  lineno : Int32
}

///|
fn decode(source : String, plan : Bool) -> Array[Reading] raise InputError {
  if source.length() > 8000000 {
    raise Invalid(0, "input too large")
  }
  let rows : Array[Reading] = []
  let header = if plan {
    "line,seq,truth"
  } else {
    "line,seq,truth,before,after"
  }
  let width = if plan { 3 } else { 5 }
  let used : Map[String, Bool] = Map([])
  let mut line = ""
  let mut prev = -1
  let mut num_lines = 0
  let mut lineno = 0
  for raw in source.split("\n") {
    lineno += 1
    let s = raw.trim().to_owned()
    if lineno == 1 {
      if s != header && s != "\u{feff}" + header {
        raise Invalid(lineno, "header")
      }
      continue
    }
    if s == "" {
      continue
    }
    if s.length() > 256 || s.contains("\"") {
      raise Invalid(lineno, "line format")
    }
    if rows.length() >= 100000 {
      raise Invalid(lineno, "row limit")
    }
    let f = s.split(",").map(v => v.trim().to_owned()).collect()
    if f.length() != width {
      raise Invalid(
        lineno,
        if plan {
          "plan needs three columns"
        } else {
          "five columns required"
        },
      )
    }
    let id = f[0]
    if id == "" ||
      id.length() > 48 ||
      id.contains_any(chars="\r\t") ||
      id.to_array().any(c => c.to_int() < 32 || c.to_int() == 127) {
      raise Invalid(lineno, "line id")
    }
    let seq = index_of_sample(f[1], lineno)
    if id != line {
      if used.contains(id) {
        raise Invalid(lineno, "non-contiguous line")
      }
      num_lines += 1
      if num_lines > 1000 {
        raise Invalid(lineno, "line count limit")
      }
      line = id
      used[id] = true
    } else if seq != prev + 1 {
      raise Invalid(lineno, "seq: duplicate, missing or out of order")
    }
    prev = seq
    let truth = reading(f[2], lineno, "truth")
    let old = if plan { None } else { reading(f[3], lineno, "before") }
    let now = if plan { None } else { reading(f[4], lineno, "after") }
    rows.push({ id, seq, truth, old, now, lineno, })
  }
  if rows.is_empty() {
    raise Invalid(1, "no rows")
  }
  rows
}

///|
// A plan must represent the full, independently acquired sequence. Compare
// every identity and reference before accumulating even a single statistic.
fn verify_input(
  samples : Array[Reading],
  manifest : String,
) -> Unit raise InputError {
  let expected = decode(manifest, true) catch {
    Invalid(n, why) => raise Invalid(n, "manifest: " + why)
  }
  for i, row in samples {
    if i >= expected.length() {
      raise Invalid(row.lineno, "extra measurement")
    }
    let ref_row = expected[i]
    if row.id != ref_row.id || row.seq != ref_row.seq {
      raise Invalid(
        row.lineno,
        "position differs from manifest row " + ref_row.lineno.to_string(),
      )
    }
    if row.truth != ref_row.truth {
      raise Invalid(
        row.lineno,
        "truth differs from manifest row " + ref_row.lineno.to_string(),
      )
    }
  }
  if expected.length() > samples.length() {
    raise Invalid(
      expected[samples.length()].lineno,
      "manifest: planned position missing at end of measurements",
    )
  }
}
