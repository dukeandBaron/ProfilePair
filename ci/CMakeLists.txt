cmake_minimum_required(VERSION 3.24)
project(ProfilePairChecks NONE)
enable_testing()
find_program(MOON_BIN NAMES moon REQUIRED)
find_program(NODE_BIN NAMES node REQUIRED)
get_filename_component(REPO "${CMAKE_CURRENT_SOURCE_DIR}/.." ABSOLUTE)
set(WORK "${CMAKE_BINARY_DIR}/checkout")
set(CLIENT "${CMAKE_BINARY_DIR}/consumer-test")
# Stage only explicit source files. No caches, generated engines or local data.
file(MAKE_DIRECTORY "${WORK}")
foreach(item IN ITEMS moon.mod moon.pkg input.mbt profile.mbt rollup.mbt
    profile_wbtest.mbt checked_test.mbt rollup_wbtest.mbt
    bridge/moon.pkg bridge/exports.mbt bridge/stream.mbt
    web/base.html web/app.js examples/scan.csv examples/tiny.csv examples/omitted-line.csv examples/plan.csv
    build.mjs cli.mjs long.mjs regression.mjs checks/verify.mjs checks/rollup.mjs)
  configure_file("${REPO}/${item}" "${WORK}/${item}" COPYONLY)
endforeach()
add_custom_target(verify ALL
  COMMAND "${MOON_BIN}" fmt --check
  COMMAND "${MOON_BIN}" check --deny-warn --target js -j 1
  COMMAND "${MOON_BIN}" check --deny-warn --target wasm-gc -j 1
  COMMAND "${MOON_BIN}" build --release --target js -j 1
  COMMAND "${NODE_BIN}" --v8-pool-size=1 build.mjs
  WORKING_DIRECTORY "${WORK}"
  VERBATIM)
foreach(target IN ITEMS js wasm-gc)
  add_test(NAME core-${target} COMMAND "${MOON_BIN}" test --target ${target} -j 1
    WORKING_DIRECTORY "${WORK}")
endforeach()
foreach(file IN ITEMS regression checks/rollup checks/verify)
  get_filename_component(name "${file}" NAME)
  add_test(NAME host-${name} COMMAND "${NODE_BIN}" --v8-pool-size=1 "${file}.mjs"
    WORKING_DIRECTORY "${WORK}")
endforeach()
add_test(NAME real-io COMMAND "${NODE_BIN}" --v8-pool-size=1 "${CMAKE_CURRENT_SOURCE_DIR}/check-io.mjs" "${WORK}")
# A second module imports public names only, with a local dependency in moon.work.
foreach(item IN ITEMS moon.mod moon.pkg input.mbt profile.mbt rollup.mbt)
  configure_file("${WORK}/${item}" "${CLIENT}/library/${item}" COPYONLY)
endforeach()
file(WRITE "${CLIENT}/moon.work" "members = [ \"library\", \"consumer\" ]\n")
file(WRITE "${CLIENT}/consumer/moon.mod" "name = \"example/downstream\"\nversion = \"0.1.0\"\nimport { \"dukeandBaron/profilepair@0.3.0\" }\n")
file(WRITE "${CLIENT}/consumer/moon.pkg" "import { \"dukeandBaron/profilepair\" @pp, }\n")
configure_file("${CMAKE_CURRENT_SOURCE_DIR}/consumer.mbt.in" "${CLIENT}/consumer/example_test.mbt" COPYONLY)
foreach(target IN ITEMS js wasm-gc)
  add_test(NAME downstream-${target} COMMAND "${MOON_BIN}" test --target ${target} -j 1
    WORKING_DIRECTORY "${CLIENT}/consumer")
  set_tests_properties(downstream-${target} PROPERTIES PASS_REGULAR_EXPRESSION "Total tests: 2, passed: 2, failed: 0")
endforeach()
