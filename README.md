<div align="center">

# 拣拣

### 看懂文件，再放心整理。

一款在浏览器里运行的 Mac 下载文件夹助手。<br>
不上传文件，不直接永久删除，整理之后还可以反悔。

[下载 Mac 版](https://github.com/dddaisy0222/jianjian-files/releases/latest/download/Jianjian-macOS-universal-v1.0.0.zip) · [网页体验](https://cowork.xiaohongshu.com/f/jianjian-files/) · [安全设计](#为什么整理是安全的)

</div>

![拣拣产品介绍](./assets/generated/jianjian-product-landscape-v6.jpg)

## 它解决什么

下载文件夹很容易变成一个无人维护的临时仓库：

- 同一份方案下载了好几次，却不知道应该留下哪份
- App 已经装好了，`.dmg` 和 `.pkg` 还一直占着空间
- `8qf2_release_v5.zip` 这种名字，过几天就想不起是什么
- 清理工具催你删除，却不解释判断依据

拣拣先把文件重新讲给你听，再让你决定如何整理。

## 能做什么

| 能力 | 拣拣怎么做 |
| --- | --- |
| 找真正的重复 | 在浏览器本地计算 SHA-256 内容指纹，不只比较文件名 |
| 认出安装文件 | 识别 `.dmg`、`.pkg` 等 Mac 安装格式，交给用户确认 |
| 解释陌生名字 | 根据扩展名、版本号和命名线索给出易懂说明 |
| 一键安全整理 | 把确认项搬进所选文件夹内的「拣拣暂存区」 |
| 撤销整理 | 当前页面未关闭前一键恢复，之后也能从 Finder 手动取回 |

## 为什么整理是安全的

拣拣的“一键”不是无条件删除：

1. 默认只选中内容指纹一致、且不是同组最新文件的重复副本。
2. 安装包需要主动勾选；陌生文件不会自动移动。
3. 整理前重新检查文件大小、修改时间与内容指纹。
4. 先完整复制到「拣拣暂存区」，校验成功后才移除原位置。
5. 任意一步失败都会停止，已完成的项目仍然可以撤销。

文件分析和移动都发生在你的 Mac 上，不会上传到服务器。

## 直接体验

### 安装 Mac App

1. 下载 [Jianjian-macOS-universal-v1.0.0.zip](https://github.com/dddaisy0222/jianjian-files/releases/latest/download/Jianjian-macOS-universal-v1.0.0.zip)。
2. 解压后，把「拣拣.app」拖进“应用程序”。
3. 首次打开时，在 Finder 中右键「拣拣.app」并选择「打开」。

支持 macOS 13 及以上，Apple Silicon 与 Intel Mac 均可使用。

> 当前版本采用临时签名，尚未经过 Apple 公证，所以第一次需要右键打开。应用不会联网，也不会上传文件。

### 网页版

打开 [Cowork 体验版](https://cowork.xiaohongshu.com/f/jianjian-files/)，推荐使用 Mac Chrome：

1. 选择“下载”文件夹并授予读写权限。
2. 查看重复文件、安装包和陌生文件的判断依据。
3. 点击「一键安全整理」，检查默认勾选项。
4. 确认后，文件会进入“下载/拣拣暂存区”。

Safari 可以完成只读体检与导出清单，但暂不支持网页写回文件夹。

## 本地运行

项目是无构建依赖的纯前端应用：

```bash
python3 -m http.server 8080
```

然后在 Mac Chrome 中访问 `http://localhost:8080`。

## 技术实现

- Swift / AppKit：轻量原生 macOS App
- File System Access API：获取用户主动授予的文件夹读写权限
- Web Crypto API：本地生成 SHA-256 内容指纹
- 原生 HTML / CSS / JavaScript：无框架、无构建依赖
- File / Blob API：导出体检报告和整理清单

## 当前边界

- 原生 App 尚未通过 Apple 公证，首次启动需要从 Finder 右键打开。
- 浏览器无法判断某个 App 是否已经安装，因此安装包不会默认勾选。
- 为控制浏览器内存占用，超过 120 MB 的同大小文件只标记为“疑似重复”。
- 撤销记录保留在当前页面会话中；关闭页面后仍可从“拣拣暂存区”手动恢复。

## Roadmap

- Apple Developer ID 签名与公证
- 原生 macOS 菜单栏版本
- 文件预览与版本差异对比
- 可解释的文件来源时间线
- 自定义整理规则与周期提醒
