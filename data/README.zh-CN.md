# 数据

解码器背后的胶片数据表，编译进网页加载的其中三个文件：来自 I3A 列表的 `site/js/dx-data.js`、来自 The Big Film Database 的 `site/js/dx-data-community.js`，以及来自提供给本工具的[自定义胶片](#custom--自定义胶片)的 `site/js/dx-data-custom.js`。前两者分开存放，因为这两个数据集的许可证不同。网页还会加载由前两者生成的 `site/js/dx-index.js`，用于按DX码和按暗盒编号查找。

| 命令 | 作用 |
|---|---|
| `npm run build:data` | 根据这里的 CSV 文件重新生成这四个文件（如果它们不是最新的，`npm test` 会失败） |
| `npm run update:community-data` | 重新下载 `source.json` 中记录的 The Big Film Database 快照；加上 `-- --latest` 则下载最新的快照 |
| `npm run stats:community-data` | 打印 [research/04](../research/04-community-database.zh-CN.md) 引用的关于该快照的数字 |
| `python3 scripts/extract-i3a-pdf.py <pdf> data/i3a-2008` | 根据 I3A 列表 PDF 的一份副本重新转录该列表（需要 PyMuPDF） |

来源变化时如何使用这些命令，在[更新数据](#更新数据)中说明。

## `i3a-2008/` – 2008 年DX码登记表

国际影像行业协会（I3A）的 *DX Codes for 135-Size Film*（2008 年 2 月）中事实内容的转录。转录和核对的方法，以及列表包含的内容，在 [research/03](../research/03-dx-numbers-and-registry.zh-CN.md) 中说明。

| 文件 | 列 |
|---|---|
| `part1-assignments.csv` | `part1`（0–127）、`assignee`（空 = 未分配）、`aps`（`yes` = 为 APS（先进摄影系统）胶片分配）、`previously`（以前的分配，取自列表中的注释） |
| `products.csv` | `part1`、`part2`（空 = 列表中的“not identified”（未指明））、`product`、`sensitizer`（章节标题）、`status`（`in-use` 或 `discontinued`：后者指“no longer manufactured … but which may still be in the marketplace”（已不再生产……但可能仍在市面上）的胶片；所在的列表没有说明属于哪一类时为空）、`page`（在 PDF 中的页码） |
| `augmented-cassette-codes.csv` | `cassette_code`、`product`、`sensitizer`：柯达的“augmented magazine bar code numbers”（增补暗盒条码编号；ISO 1007，附录 A.4） |

CSV 文件按印刷原样保留列表，包括出现了两次的三行；构建步骤会去掉这些重复行。

## `big-film-database/` – 社区数据

> **The Big Film Database (dxdatabase) © 2018 by Dxdatabase**，<https://github.com/dxdatabase/Open-source-film-database>，采用 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 许可证。

这个文件夹中的文件是一个改编后的子集，仍然采用 CC BY-SA 4.0 许可证。`source.json` 记录了上游的提交和获取日期。对上游 `film_database.csv` 所做的修改：

1. 只保留带有 `DX extract` 或 `DX full` 编号的行。
2. 删除了 `Pic` 列（包装盒图片的文件名）。
3. 在最前面加了一列 `ID`：我们为每一行编的记录编号，因为该数据库本身没有。

构建 `site/js/dx-data-community.js` 时，会去掉文本字段中的 HTML 标记，把不换行空格改为普通空格，把连续的空格合并为一个，并去掉字段首尾的空格；还会把 `#` 搜索标签从名称中分离出来，并把各行压缩成数组。

| 列 | 含义 |
|---|---|
| `ID` | 我们为这一行编的记录编号（见上文） |
| `DX extract` | 16 × 第 1 部分 + 第 2 部分（四位数字） |
| `DX full` | 六位数的暗盒编号 |
| `Name` | 产品名称，可以带有 `#` 搜索标签 |
| `Original Film or informations` | 备注，常常是贴牌胶片背后的原厂乳剂 |
| `Manufacturer`、`Country`、`Distributor` | 自由文本 |
| `reliability` | 数据库对 `Original Film or informations` 一列中备注的把握，从 0（低）到 4（高） |
| `Beginning year`、`End year` | 自由文本，例如 `~1990 ?` |
| `Ava` | 供应情况：2 表示在售，1 表示不确定是否停产，0 表示停产 |

数据质量方面的发现在 [research/04](../research/04-community-database.zh-CN.md) 中说明。

## `custom/` – 自定义胶片

`films.csv` 列出提供给本工具的自定义胶片。这个文件以文本形式手动编辑，文件开头的注释简要说明了下面的内容。其他来源的文件不会因此增加任何内容。

一行是一种胶片：各单元格用半角逗号分隔，顺序与表头行一致。以 `#` 开头的行是注释，空行会被跳过：两者都不会编译进页面。

| 列 | 含义 |
|---|---|
| `part1`、`part2` | DX码的两个部分，1 至 127 和 0 至 15（DX 79-15 为 79 和 15）：两个都填，或者都不填 |
| `name` | 胶片名称 |
| `maker` | 制造厂 |
| `cassette` | 六位数的暗盒编号，其中间四位数字就是DX码（16 × 第 1 部分 + 第 2 部分） |
| `note` | 备注 |
| `status` | `on the market`（在售）、`possibly discontinued`（可能已停产）或 `discontinued`（停产） |
| `from`、`to` | 开始和结束生产的年份，自由文本 |
| `country`、`distributor` | 自由文本 |

必填的是 `name` 和DX码，DX码写成 `part1` 和 `part2`，或者写成 `cassette`。其他单元格都可以留空，但逗号要保留：每一行的单元格数都与表头相同。含有半角逗号的单元格要放在双引号中。

构建步骤会拒绝它无法使用的行，并指出是哪一行，例如 `films.csv line 31: no name`：没有名称或没有DX码的行、只有 `part1` 而没有 `part2`、超出范围的数字、不是六位数字或中间四位数字给出另一个DX码的暗盒编号、三种之外的状态、单元格比表头多或少，或者同一种胶片出现两次。它不做任何猜测或更正。只有暗盒编号不同的两行，是带有两个暗盒编号的同一种胶片。

## 记录编号和版本号

每一行都有一个记录编号：`bfd-` 加上该行在 `big-film-database/film_database_dx.csv` 中的 `ID`；`i3a-` 加上该行在 `products.csv` 中的位置（`augmented-cassette-codes.csv` 中的行用 `i3a-a`），不计表头：`i3a-137` 在第 138 行。更新脚本让数据库中没有改变的行保留原来的编号，并且绝不把一个编号给另一行。自定义胶片的每一行都有一个编号：`c-` 加上该行在 `custom/films.csv` 中写有胶片的各行里的位置，不计注释、空行和表头行：`c-3` 是其中第三行，占两行的胶片有两个编号。在中间添加或删除一行，其后各行的编号都会改变，所以新胶片要加在末尾。

`npm run build:data` 写出的前三个文件共用一个版本号：要一起发布它们。自定义胶片的文件没有版本号：没有索引引用其中的胶片，所以它可以单独改变。

## 更新数据

### 添加自定义胶片

1. 在 `custom/films.csv` 的末尾加一行：在这里用编辑器编辑，或者在 github.com 上该文件的页面中点铅笔图标编辑，然后拉取那次提交。
2. 重新生成页面的文件并运行测试：

   ```sh
   npm run build:data
   npm test
   ```

   构建步骤会指出它无法使用的行。只要 `site/js/dx-data-custom.js` 不是最新的，`npm test` 就会失败，在 GitHub 上也一样：只改了 `films.csv` 的提交通不过 GitHub 的测试，在生成的文件也提交之前，不会发布任何内容。
3. 提交这两个文件并推送。

测试和快照有自己的胶片（`tests/fixtures/custom-films.csv`），所以这里添加的胶片不会改变它们。有一项浏览器测试会加载这个文件中的胶片，只检查每一种都能找到。截图和视频显示的是页面的实际内容。`npm run media` 会重新截图，截图有变化时才重新录制视频：只出现在视频中的胶片需要 `npm run media -- --force`。

### The Big Film Database 更新时

1. 下载最新版本：

   ```sh
   npm run update:community-data -- --latest
   ```

   这会从 GitHub 获取 `film_database.csv`，保留带有 DX extract 或暗盒编号的行，并在 `big-film-database/source.json` 中记录该提交。要获取某个特定的提交，使用 `-- --commit` 加上它完整的 40 位哈希值。不加选项时，会重新下载已记录的那个提交，文件因此保持不变。
2. 重新生成页面的数据文件并运行测试：

   ```sh
   npm run build:data
   npm run check:regressions -- --update
   npm test
   npm run test:e2e
   npm run check:regressions
   ```

   第二条命令会重新写出 `tests/regressions/` 中的快照：它们记录页面和查询所显示的内容，这些内容随数据而变。之后 `git diff tests/regressions` 会显示这次更新在其中改变了什么。最后一条命令再检查一次快照：为通过测试所做的更正（例如某个示例的编号）可能改变页面显示的内容。除了数据的结构，有些测试还检查数据库的快照本身：检查 research/04 所引用数字的那项测试，在完成第 3 步之前会失败；还有几项测试指名检查特定的行，例如 DX extract 与暗盒编号不一致的那些行。改变了的行会得到新的 `bfd-` 编号；`npm test` 会指出 `site/js/app.js` 中哪个示例的编号需要更新。如果上游重命名或删除了某一列，更新或构建会报错停止，并在错误信息中指出该列；请相应修改 `scripts/update-community-data.mjs` 或 `scripts/build-data.mjs`。如果测试“is a cleaned subset of the rows with a DX extract or a cassette number”（是带有 DX extract 或暗盒编号的行的已清理子集）失败，说明某一行包含构建步骤还不会清理的内容，例如一种新的标记。
3. 更新 [research/04](../research/04-community-database.zh-CN.md) 及其英文版。`npm run stats:community-data` 会打印该报告在摘要、“所用快照”、“数据质量方面的发现”和“现代胶片的覆盖情况”中引用的数字；提交的日期可以在 GitHub 上看到。

### I3A 列表需要更正时

2008 年 2 月的列表是能找到的最新版本（[research/03](../research/03-dx-numbers-and-registry.zh-CN.md)），所以它的表格只会因为更正转录错误而改变。请在 `scripts/extract-i3a-pdf.py` 中修正出错的原因，而不是手动编辑 CSV 文件，这样它们仍然可以从 PDF（链接见 [research/06](../research/06-sources-and-licensing.zh-CN.md#来源)）重新生成；然后再次运行该脚本。如果脚本提取出的第 1 部分表与列表自身的汇总页不一致，脚本会停止。然后按上面的步骤重新构建并测试。有几个单元测试检查 2008 年列表中的数量（91 个已分配的第 1 部分编号，386 个不同的产品行）；只有当更正改变了这些数量时，这些测试才需要修改。如果更正时在 `products.csv` 中增删了一行，其后各行的 `i3a-` 编号都会改变；`npm test` 会指出 `site/js/app.js` 中哪个示例的编号需要更新。

### 如果出现更新的 I3A 版本

较新的列表会放在它自己的文件夹中，例如 `data/i3a-2009/`。这需要让提取脚本适应它的排版，把 `scripts/build-data.mjs` 中的路径和 `I3A_SOURCE` 描述指向它，在测试中写入新的数量，并在 research/03 中新增一节。
