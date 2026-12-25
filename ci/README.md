# ProfilePair 本地集成检查

在项目根目录运行 `ctest -S ci/dashboard.cmake -V`。需要 CMake / CTest 3.24 或更高版本、Ninja、MoonBit 工具链与 Node.js 20 以上版本。当前在 CTest 3.29.5、MoonBit 0.1.20261218、Node.js 24.22.3 的 Windows 环境通过。依赖请事先安装，脚本不下载工具、不发布结果、不创建后台任务。

使用 [CTest Dashboard 脚本](https://cmake.org/cmake/help/latest/manual/ctest.1.html)的 Experimental 模式。每次在 _build/dashboard 下新建运行目录，按白名单复制必要输入。源码目录中的旧构建产物不能充当成功证据。依次检查格式、用警告视为错误的方式检查 JS 和 Wasm GC、构建发布用 JS 及离线 HTML，然后串行跑测试。

|测试|失败代表什么|
|---|---|
|core-js、core-wasm-gc|核心或公开接口测试未通过|
|host-regression|示例或阈值回归|
|host-rollup|分块总表不一致、跨块缺口断裂或应拒绝的输入没有被拒绝|
|host-verify|随机整数参考或输入变异检查失败|
|real-io|实际文件入口输出不一致，或者畸形输入仍然产生报告|
|downstream-js、downstream-wasm-gc|独立模块不能导入、无法核验整批与分块调用，或实际测试数不符|

命令失败时按终端提示检查当次运行目录的 Testing/Temporary。成功后读取控制台最后报告路径的 tests.xml。要复核正常模块边界，可检查运行目录下的 consumer-test。它有自己的 moon.work 和两个 moon.mod，通过 [MoonBit 本地工作区解析](https://docs.moonbitlang.com/en/stable/toolchain/moon/module.html)引入库，只使用公开名称。测试调用方由项目内自建，它没有证明外部用户采用。

这是可以接入持续集成的本地一次性检查。该项目没有启用托管作业或提交触发器。检查成功不代表主办方验收、生产部署或精度认证。本检查配置及示例同样使用 Codex 辅助撰写并经本地实跑。
