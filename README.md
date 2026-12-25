# ProfilePair

**配对比较有序测线。把真正修复的点、丢失的输出和缺失的采集记录分开。**

A MoonBit library and offline viewer for comparing two ordered measurement runs. An optional acquisition manifest catches missing scans, clipped endpoints and reference drift before scoring.

**长测线新入口**　已具备独立采集清单且只需整批汇总时，完成下方源码构建后可运行 `node long.mjs examples/scan.csv 0.30 examples/plan.csv`。该模式在两遍读取之间核对文件内容，以整数分桶精确选择 P95，保留跨块缺口。输出不含逐点记录。详见[长测线方法、复现与负例](docs/rollup.md)。下方原有网页演示仍为 0.2.0 的整批明细功能。

[下载独立 HTML 演示](https://raw.githubusercontent.com/dukeandBaron/ProfilePair/main/examples/offline.html) · [方法与反例](docs/design.md) · [测试数据](examples/scan.csv) · [来源与许可](docs/provenance.md)

![合成样例的九格分析与补测成本](docs/example.png)

## 60 秒复现一个容易遗漏的问题

下载 HTML 文件到本机，用近期浏览器打开。若网页显示源码，请直接保存该文件再打开。也可下载仓库 ZIP，解压后打开 examples/offline.html。无需服务器、账户或联网。示例为合成数据。

1. 初始容差 0.30。192 个位置，144 个有参考，99 个在两版均有输出。点击“错误转空”看到编号 97、99、118、129、133。22 个超差降至 6 个，只有 11 个真正改对。
2. 点“模拟缺一条测线”。第三组整段丢失，结果文件内部仍连续。采集清单会在第 98 行发现位置不符，停止出分。
3. 点“移除清单”。同一截短文件可以算出数值，但页面会提示未核对采集范围，分母只剩 96 个有参考的位置。
4. 点“合成示例”恢复，拖动补测代价到 3.2 和 4。比较两版何时持平、何时发生反转。切换测线可以查看哪段连续缺口变长。

## 从自己的数据开始

先导入 [五列结果表](examples/tiny.csv)，再选独立保存的三列采集清单。清单首行为 `line,seq,truth`。行序、测线名、编号、参考值及其是否缺失都须一致。必须由采集端独立保存预期记录，不要从已过滤的结果反推清单。无清单时仍能比较两个版本，但无法证明采集范围完整。JSON 导出全批，CSV 导出当前筛选的全部页。输出含编号，请自行保管。

## 源码构建

**一次运行完整的本地集成检查**　安装下述 MoonBit 和 Node.js，并把 CMake 3.24 以上版本的 CTest 与 Ninja 加入可执行路径后，在项目根目录执行 `ctest -S ci/dashboard.cmake -V`。该命令新建独立工作目录，顺序执行格式、双后端检查、构建与八项测试，输出 JUnit XML。也会创建另一个本地 MoonBit 模块，检查能否只通过公开接口调用本库。详见[检查流程与限制](ci/README.md)。

本版在 Windows 上以 moon 0.1.20261218、moonc v1.0.0-rc3、配套标准库和 Node.js 24 测试。开发需 [MoonBit 工具链](https://www.moonbitlang.com/download/) 和 Node.js 20+。在仓库根目录依次执行。

```text
moon test --target js -j 1
moon test --target wasm-gc -j 1
moon build --target js --release -j 1
node build.mjs
node regression.mjs
node checks/verify.mjs
node checks/rollup.mjs
node cli.mjs examples/scan.csv 0.30 examples/plan.csv
node long.mjs examples/scan.csv 0.30 examples/plan.csv 512
```

运行 `node cli.mjs examples/omitted-line.csv 0.30 examples/plan.csv` 应返回非零状态，且标准输出没有报告。去掉最后的清单参数可观察 unverified 状态。使用 `node checks/verify.mjs --large` 可附加十万行边界复核，建议预留足够内存。默认复核包含 388 次输入变动，以及 256 批、892 条测线、37,212 个随机位置的独立整数对照。以上是本地软件测试，不代表测量设备精度。

## 在 MoonBit 中使用

根包提供可导入的统计库。bridge 只将两个入口导出为 JavaScript 函数，浏览器和命令行共享生成的引擎。下例在模块内作为外部包测试，读者可在 checked_test.mbt 中看到完整示例。该包尚未发布到 Mooncakes。

```mbt
test "compare paired measurements" {
  let report = @profilepair.audit_checked(
    "line,seq,truth,before,after\nA,0,0.1,0.4,0.5",
    "0.30",
    "line,seq,truth\nA,0,0.1",
  )
  assert_eq(report.total.cells[1], 1)
}
```

## 输入约定

```csv
line,seq,truth,before,after
A,0,0,0.30,0.29
A,1,0.1,0.5,
B,3,,0.4,0.5
```

- 使用 UTF-8 的五列简单 CSV，可有 BOM、LF 或 CRLF。支持空行和字段两端空格，不支持引号、字段内逗号、换行或控制符。每行不超过 256 个代码单元。适配器最多读取 8,000,000 字节，最多 100,000 行、1,000 段测线。
- 测线名非空，最长 48 个 UTF-16 代码单元。同一测线的记录连续成段，不可隔行重开。编号为 1 至 8 位十进制数字，起点自定，后续每次加一。前导零不改变数字身份。跨测线可重用编号。漏位置须补空行记录，例如 A,2,,,。程序不能发现输入清单开头或结尾被截短。
- 三个数值同坐标、同单位，绝对值小于 1000，最多六位小数，不接受指数、NaN 或无穷。整数零有效。空白表示没有观测。容差非负，单位和精度约束相同。请先确定业务容差，再看结果。
- 没有参考值时不对两版判对错，只统计有无输出。连续缺口检查的是实际输出的空白段，因而包括没有参考的位置。每到新测线都截断，不连接两个工件。

## 接口和口径

MoonBit 的 audit(source, threshold) 返回 Report，输入异常抛出 InputError。analyze_text 和 analyze_checked 供外部调用，输出报告或带 error 字段的 JSON 字符串。记录里的 before、after 为状态码，不是原始测量值。没有值的可选字段可能省略，不能默认补零。

| 字段 | 含义 |
|---|---|
| coverage_check | matched 表示两表逐行相符，unverified 表示没有独立清单。 |
| total / by_line | 全局和每条测线，独立维护分母。 |
| cells | 长度九的行优先矩阵。行是旧版，列是新版。0 合格，1 超差，2 无输出。总和为有参考的位置数。 |
| unknown / orphan_a / orphan_b | 没有参考值的位置数及其中旧版、新版仍给出的结果数。 |
| p95_a / p95_b | 只在两版都有结果的可评分交集上算绝对误差。升序取零基索引 ceil(0.95 × (n − 1))，空交集不返回数值。 |
| gaps / longest_a / longest_b | 缺口按版本分别列出，首末编号均包含。最长长度是单条测线的最大值。 |
| bad_delta / missing_delta | 有参考位置的新版超差数、无输出数分别减旧版。 |
| crossing | 当非负权重存在唯一交点时返回。无交点和全段相等由两项变化量进一步区分。 |

数值按输入单位放大一百万倍用整数比较，上界保证两数之差仍在有符号 32 位范围内。绝对误差严格大于阈值才算超差。每超差一次计 1，每次无输出计 w。相对成本变化为 bad_delta + w × missing_delta。按位置线性累加仅作敏感性分析，存在按工件补测、停线固定成本或不同风险等级时需另外建模。

九宫格、缺口及分组计数按顺序扫描，分位数用排序，全批时间上界 O(n log n)，内存 O(n)。页面保留所有明细，不建议在低内存设备上导入极限批量。


## 许可

[MIT](LICENSE)。标准库许可及声明随附，详见 [开发来源](docs/provenance.md)。
