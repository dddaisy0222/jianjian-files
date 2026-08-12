import AppKit
import CryptoKit
import Foundation

enum FindingCategory: String {
    case duplicate = "重复文件"
    case installer = "安装包"
    case unknown = "看不懂"
}

final class Finding {
    let url: URL
    let size: Int64
    let modifiedAt: Date
    let category: FindingCategory
    let reason: String
    let detail: String
    let exactDuplicate: Bool
    var isSelected: Bool

    init(
        url: URL,
        size: Int64,
        modifiedAt: Date,
        category: FindingCategory,
        reason: String,
        detail: String,
        exactDuplicate: Bool = false,
        isSelected: Bool = false
    ) {
        self.url = url
        self.size = size
        self.modifiedAt = modifiedAt
        self.category = category
        self.reason = reason
        self.detail = detail
        self.exactDuplicate = exactDuplicate
        self.isSelected = isSelected
    }
}

struct MoveRecord {
    let originalURL: URL
    let quarantineURL: URL
}

final class AppDelegate: NSObject, NSApplicationDelegate, NSTableViewDataSource, NSTableViewDelegate {
    private let fileManager = FileManager.default
    private let maxHashSize: Int64 = 120 * 1024 * 1024

    private var window: NSWindow!
    private var tableView: NSTableView!
    private var chooseButton: NSButton!
    private var organizeButton: NSButton!
    private var undoButton: NSButton!
    private var folderLabel: NSTextField!
    private var summaryLabel: NSTextField!
    private var detailLabel: NSTextField!
    private var statusLabel: NSTextField!
    private var progressIndicator: NSProgressIndicator!

    private var selectedFolder: URL?
    private var findings: [Finding] = []
    private var moveHistory: [MoveRecord] = []

    func applicationDidFinishLaunching(_ notification: Notification) {
        buildWindow()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        true
    }

    private func buildWindow() {
        window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1120, height: 760),
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered,
            defer: false
        )
        window.title = "拣拣"
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        window.minSize = NSSize(width: 880, height: 620)
        window.center()
        window.backgroundColor = NSColor(calibratedRed: 0.972, green: 0.965, blue: 0.947, alpha: 1)

        let root = NSView()
        root.translatesAutoresizingMaskIntoConstraints = false
        window.contentView = root

        let sidebar = buildSidebar()
        let content = buildContent()
        root.addSubview(sidebar)
        root.addSubview(content)

        NSLayoutConstraint.activate([
            sidebar.leadingAnchor.constraint(equalTo: root.leadingAnchor),
            sidebar.topAnchor.constraint(equalTo: root.topAnchor),
            sidebar.bottomAnchor.constraint(equalTo: root.bottomAnchor),
            sidebar.widthAnchor.constraint(equalToConstant: 228),
            content.leadingAnchor.constraint(equalTo: sidebar.trailingAnchor),
            content.trailingAnchor.constraint(equalTo: root.trailingAnchor),
            content.topAnchor.constraint(equalTo: root.topAnchor),
            content.bottomAnchor.constraint(equalTo: root.bottomAnchor)
        ])
    }

    private func buildSidebar() -> NSView {
        let sidebar = NSView()
        sidebar.translatesAutoresizingMaskIntoConstraints = false
        sidebar.wantsLayer = true
        sidebar.layer?.backgroundColor = NSColor(calibratedRed: 0.943, green: 0.933, blue: 0.912, alpha: 1).cgColor

        let mark = label("拣", size: 20, weight: .bold, color: .white)
        mark.alignment = .center
        mark.wantsLayer = true
        mark.layer?.backgroundColor = NSColor(calibratedRed: 0.93, green: 0.45, blue: 0.35, alpha: 1).cgColor
        mark.layer?.cornerRadius = 11

        let title = label("拣拣", size: 20, weight: .semibold)
        let tagline = label("看懂文件，再放心整理", size: 10, color: .secondaryLabelColor)
        let brandText = stack([title, tagline], orientation: .vertical, spacing: 3)
        let brand = stack([mark, brandText], spacing: 11)

        folderLabel = label("还没有选择文件夹", size: 11, color: .secondaryLabelColor)
        folderLabel.maximumNumberOfLines = 3
        detailLabel = label("文件只在这台 Mac 上分析", size: 10, color: .secondaryLabelColor)
        detailLabel.maximumNumberOfLines = 2

        let privacy = label("●  本地分析 · 不上传", size: 10, weight: .medium, color: NSColor(calibratedRed: 0.34, green: 0.49, blue: 0.38, alpha: 1))
        privacy.wantsLayer = true
        privacy.layer?.backgroundColor = NSColor(calibratedRed: 0.89, green: 0.93, blue: 0.89, alpha: 1).cgColor
        privacy.layer?.cornerRadius = 10
        privacy.alignment = .center

        let hint = label("安全整理会把文件搬进所选目录内的“拣拣暂存区”，不会直接永久删除。", size: 10, color: .secondaryLabelColor)
        hint.maximumNumberOfLines = 0

        let top = stack([brand, separator(), folderLabel, detailLabel, privacy], orientation: .vertical, spacing: 17)
        let bottom = stack([separator(), hint], orientation: .vertical, spacing: 14)
        sidebar.addSubview(top)
        sidebar.addSubview(bottom)

        mark.translatesAutoresizingMaskIntoConstraints = false
        privacy.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            mark.widthAnchor.constraint(equalToConstant: 42),
            mark.heightAnchor.constraint(equalToConstant: 42),
            privacy.heightAnchor.constraint(equalToConstant: 31),
            top.leadingAnchor.constraint(equalTo: sidebar.leadingAnchor, constant: 22),
            top.trailingAnchor.constraint(equalTo: sidebar.trailingAnchor, constant: -22),
            top.topAnchor.constraint(equalTo: sidebar.topAnchor, constant: 54),
            bottom.leadingAnchor.constraint(equalTo: sidebar.leadingAnchor, constant: 22),
            bottom.trailingAnchor.constraint(equalTo: sidebar.trailingAnchor, constant: -22),
            bottom.bottomAnchor.constraint(equalTo: sidebar.bottomAnchor, constant: -24)
        ])
        return sidebar
    }

    private func buildContent() -> NSView {
        let content = NSView()
        content.translatesAutoresizingMaskIntoConstraints = false

        let eyebrow = label("MAC DOWNLOADS CHECKUP", size: 10, weight: .semibold, color: .secondaryLabelColor)
        let headline = label("下载文件夹，今天值得整理什么？", size: 30, weight: .bold)
        summaryLabel = label("选择一个文件夹，拣拣会在本机找重复文件、安装包和陌生名字。", size: 13, color: .secondaryLabelColor)
        summaryLabel.maximumNumberOfLines = 2

        chooseButton = actionButton("选择文件夹", target: self, action: #selector(chooseFolder))
        organizeButton = actionButton("一键安全整理", target: self, action: #selector(organizeSelected))
        organizeButton.isEnabled = false
        undoButton = secondaryButton("撤销本次整理", target: self, action: #selector(undoMoves))
        undoButton.isHidden = true
        let actions = stack([chooseButton, organizeButton, undoButton], spacing: 9)

        let intro = stack([eyebrow, headline, summaryLabel, actions], orientation: .vertical, spacing: 10)
        intro.setCustomSpacing(22, after: summaryLabel)

        progressIndicator = NSProgressIndicator()
        progressIndicator.translatesAutoresizingMaskIntoConstraints = false
        progressIndicator.style = .spinning
        progressIndicator.controlSize = .small
        progressIndicator.isHidden = true
        statusLabel = label("等待体检", size: 11, color: .secondaryLabelColor)
        let status = stack([progressIndicator, statusLabel], spacing: 8)

        tableView = NSTableView()
        tableView.delegate = self
        tableView.dataSource = self
        tableView.headerView = nil
        tableView.rowHeight = 67
        tableView.intercellSpacing = NSSize(width: 0, height: 1)
        tableView.backgroundColor = .clear
        tableView.selectionHighlightStyle = .none

        let column = NSTableColumn(identifier: NSUserInterfaceItemIdentifier("finding"))
        column.resizingMask = .autoresizingMask
        tableView.addTableColumn(column)

        let scroll = NSScrollView()
        scroll.translatesAutoresizingMaskIntoConstraints = false
        scroll.documentView = tableView
        scroll.hasVerticalScroller = true
        scroll.drawsBackground = false
        scroll.wantsLayer = true
        scroll.layer?.backgroundColor = NSColor.white.withAlphaComponent(0.62).cgColor
        scroll.layer?.borderColor = NSColor.separatorColor.cgColor
        scroll.layer?.borderWidth = 1
        scroll.layer?.cornerRadius = 13

        content.addSubview(intro)
        content.addSubview(status)
        content.addSubview(scroll)
        NSLayoutConstraint.activate([
            intro.leadingAnchor.constraint(equalTo: content.leadingAnchor, constant: 42),
            intro.trailingAnchor.constraint(lessThanOrEqualTo: content.trailingAnchor, constant: -42),
            intro.topAnchor.constraint(equalTo: content.topAnchor, constant: 54),
            status.leadingAnchor.constraint(equalTo: content.leadingAnchor, constant: 42),
            status.topAnchor.constraint(equalTo: intro.bottomAnchor, constant: 26),
            progressIndicator.widthAnchor.constraint(equalToConstant: 16),
            progressIndicator.heightAnchor.constraint(equalToConstant: 16),
            scroll.leadingAnchor.constraint(equalTo: content.leadingAnchor, constant: 42),
            scroll.trailingAnchor.constraint(equalTo: content.trailingAnchor, constant: -42),
            scroll.topAnchor.constraint(equalTo: status.bottomAnchor, constant: 14),
            scroll.bottomAnchor.constraint(equalTo: content.bottomAnchor, constant: -34)
        ])
        return content
    }

    @objc private func chooseFolder() {
        let panel = NSOpenPanel()
        panel.title = "选择要整理的文件夹"
        panel.message = "建议先选择“下载”文件夹。拣拣只会处理你主动选择的目录。"
        panel.prompt = "开始体检"
        panel.canChooseFiles = false
        panel.canChooseDirectories = true
        panel.allowsMultipleSelection = false
        guard panel.runModal() == .OK, let folder = panel.url else { return }
        selectedFolder = folder
        folderLabel.stringValue = folder.path
        scan(folder)
    }

    private func scan(_ folder: URL) {
        setBusy(true, message: "正在本地体检…")
        findings = []
        organizeButton.isEnabled = false
        tableView.reloadData()

        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            guard let self else { return }
            let result = self.analyze(folder)
            DispatchQueue.main.async {
                self.findings = result
                self.tableView.reloadData()
                self.organizeButton.isEnabled = result.contains(where: { $0.isSelected })
                let duplicateCount = result.filter { $0.category == .duplicate }.count
                let installerCount = result.filter { $0.category == .installer }.count
                let unknownCount = result.filter { $0.category == .unknown }.count
                let selectedSize = result.filter(\.isSelected).reduce(Int64(0)) { $0 + $1.size }
                self.summaryLabel.stringValue = "\(duplicateCount) 个重复项 · \(installerCount) 个安装包 · \(unknownCount) 个陌生文件；默认可安全整理 \(self.formatBytes(selectedSize))"
                self.setBusy(false, message: result.isEmpty ? "这个文件夹很干净" : "体检完成 · 勾选后可安全整理")
            }
        }
    }

    private func analyze(_ folder: URL) -> [Finding] {
        let keys: Set<URLResourceKey> = [.isRegularFileKey, .fileSizeKey, .contentModificationDateKey, .isHiddenKey]
        guard let enumerator = fileManager.enumerator(
            at: folder,
            includingPropertiesForKeys: Array(keys),
            options: [.skipsHiddenFiles, .skipsPackageDescendants],
            errorHandler: { _, _ in true }
        ) else { return [] }

        var fileInfo: [(url: URL, size: Int64, date: Date)] = []
        for case let url as URL in enumerator {
            if url.pathComponents.contains("拣拣暂存区") {
                if (try? url.resourceValues(forKeys: [.isDirectoryKey]).isDirectory) == true {
                    enumerator.skipDescendants()
                }
                continue
            }
            guard let values = try? url.resourceValues(forKeys: keys),
                  values.isRegularFile == true,
                  values.isHidden != true else { continue }
            fileInfo.append((url, Int64(values.fileSize ?? 0), values.contentModificationDate ?? .distantPast))
        }

        var results: [Finding] = []
        let bySize = Dictionary(grouping: fileInfo.filter { $0.size > 0 }, by: \.size)

        for (_, group) in bySize where group.count > 1 {
            if group[0].size <= maxHashSize {
                let byHash = Dictionary(grouping: group, by: { sha256($0.url) ?? UUID().uuidString })
                for (_, identical) in byHash where identical.count > 1 {
                    let newest = identical.max(by: { $0.date < $1.date })?.url
                    for item in identical {
                        results.append(Finding(
                            url: item.url,
                            size: item.size,
                            modifiedAt: item.date,
                            category: .duplicate,
                            reason: "内容完全相同",
                            detail: item.url == newest ? "这是同组中最新的文件，默认保留。" : "与同组文件的 SHA-256 指纹一致，默认加入安全整理。",
                            exactDuplicate: true,
                            isSelected: item.url != newest
                        ))
                    }
                }
            } else {
                for item in group {
                    results.append(Finding(
                        url: item.url,
                        size: item.size,
                        modifiedAt: item.date,
                        category: .duplicate,
                        reason: "大小相同，建议核对",
                        detail: "文件超过 120 MB，为控制内存占用，仅标记为疑似重复。",
                        isSelected: false
                    ))
                }
            }
        }

        let resultURLs = Set(results.map(\.url))
        for item in fileInfo where !resultURLs.contains(item.url) {
            let ext = item.url.pathExtension.lowercased()
            let name = item.url.lastPathComponent.lowercased()
            if ["dmg", "pkg", "mpkg"].contains(ext) {
                results.append(Finding(
                    url: item.url,
                    size: item.size,
                    modifiedAt: item.date,
                    category: .installer,
                    reason: "Mac 安装文件",
                    detail: "确认应用已经安装后可以勾选。拣拣不会默认替你判断。",
                    isSelected: false
                ))
            } else if ["log", "tmp", "temp"].contains(ext)
                        || name.contains("debug")
                        || name.contains("crash")
                        || name.range(of: #"[a-f0-9]{10,}"#, options: .regularExpression) != nil {
                results.append(Finding(
                    url: item.url,
                    size: item.size,
                    modifiedAt: item.date,
                    category: .unknown,
                    reason: ext == "log" ? "可能是调试日志" : "文件名缺少可读线索",
                    detail: "陌生文件不会被自动勾选，请预览确认后再决定。",
                    isSelected: false
                ))
            }
        }
        return results.sorted {
            if $0.category.rawValue != $1.category.rawValue { return $0.category.rawValue < $1.category.rawValue }
            return $0.url.lastPathComponent.localizedStandardCompare($1.url.lastPathComponent) == .orderedAscending
        }
    }

    private func sha256(_ url: URL) -> String? {
        guard let stream = InputStream(url: url) else { return nil }
        stream.open()
        defer { stream.close() }
        var hash = SHA256()
        let bufferSize = 1024 * 1024
        let buffer = UnsafeMutablePointer<UInt8>.allocate(capacity: bufferSize)
        defer { buffer.deallocate() }
        while stream.hasBytesAvailable {
            let count = stream.read(buffer, maxLength: bufferSize)
            if count < 0 { return nil }
            if count == 0 { break }
            hash.update(data: Data(bytes: buffer, count: count))
        }
        return hash.finalize().map { String(format: "%02x", $0) }.joined()
    }

    @objc private func organizeSelected() {
        guard let root = selectedFolder else { return }
        let selected = findings.filter(\.isSelected)
        guard !selected.isEmpty else { return }

        let alert = NSAlert()
        alert.messageText = "把 \(selected.count) 个文件搬进“拣拣暂存区”？"
        alert.informativeText = "不会永久删除。整理完成后可以在本次应用运行期间撤销，也可以在 Finder 中手动取回。"
        alert.alertStyle = .warning
        alert.addButton(withTitle: "安全整理")
        alert.addButton(withTitle: "取消")
        guard alert.runModal() == .alertFirstButtonReturn else { return }

        setBusy(true, message: "正在安全整理…")
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            guard let self else { return }
            var completed: [MoveRecord] = []
            var failure: Error?
            for finding in selected {
                do {
                    let quarantineRoot = root.appendingPathComponent("拣拣暂存区", isDirectory: true)
                    let parentPath = finding.url.deletingLastPathComponent().resolvingSymlinksInPath().standardizedFileURL.path
                    let rootPath = root.resolvingSymlinksInPath().standardizedFileURL.path
                    let relativeParent = parentPath == rootPath
                        ? ""
                        : String(parentPath.dropFirst(rootPath.count + 1))
                    let destinationFolder = relativeParent.isEmpty
                        ? quarantineRoot
                        : quarantineRoot.appendingPathComponent(relativeParent, isDirectory: true)
                    try self.fileManager.createDirectory(at: destinationFolder, withIntermediateDirectories: true)
                    let destination = self.uniqueURL(in: destinationFolder, name: finding.url.lastPathComponent)
                    try self.fileManager.moveItem(at: finding.url, to: destination)
                    completed.append(MoveRecord(originalURL: finding.url, quarantineURL: destination))
                } catch {
                    failure = error
                    break
                }
            }
            DispatchQueue.main.async {
                self.moveHistory.append(contentsOf: completed)
                self.undoButton.isHidden = self.moveHistory.isEmpty
                self.setBusy(false, message: failure == nil ? "整理完成 · 可以撤销" : "部分项目已完成，遇到错误后停止")
                if let failure {
                    self.showError("整理没有全部完成", detail: failure.localizedDescription)
                }
                self.scan(root)
            }
        }
    }

    @objc private func undoMoves() {
        guard !moveHistory.isEmpty else { return }
        setBusy(true, message: "正在撤销整理…")
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            guard let self else { return }
            var restored = 0
            var remaining = self.moveHistory
            while let move = remaining.last {
                do {
                    try self.fileManager.createDirectory(at: move.originalURL.deletingLastPathComponent(), withIntermediateDirectories: true)
                    let destination = self.uniqueURL(in: move.originalURL.deletingLastPathComponent(), name: move.originalURL.lastPathComponent)
                    try self.fileManager.moveItem(at: move.quarantineURL, to: destination)
                    remaining.removeLast()
                    restored += 1
                } catch {
                    DispatchQueue.main.async {
                        self.moveHistory = remaining
                        self.undoButton.isHidden = remaining.isEmpty
                        self.setBusy(false, message: "撤销未全部完成")
                        self.showError("撤销遇到问题", detail: error.localizedDescription)
                    }
                    return
                }
            }
            DispatchQueue.main.async {
                self.moveHistory = []
                self.undoButton.isHidden = true
                self.setBusy(false, message: "已恢复 \(restored) 个文件")
                if let folder = self.selectedFolder { self.scan(folder) }
            }
        }
    }

    private func uniqueURL(in folder: URL, name: String) -> URL {
        let original = folder.appendingPathComponent(name)
        guard fileManager.fileExists(atPath: original.path) else { return original }
        let source = URL(fileURLWithPath: name)
        let ext = source.pathExtension
        let stem = source.deletingPathExtension().lastPathComponent
        var index = 1
        while true {
            let candidateName = ext.isEmpty ? "\(stem) (\(index))" : "\(stem) (\(index)).\(ext)"
            let candidate = folder.appendingPathComponent(candidateName)
            if !fileManager.fileExists(atPath: candidate.path) { return candidate }
            index += 1
        }
    }

    func numberOfRows(in tableView: NSTableView) -> Int { findings.count }

    func tableView(_ tableView: NSTableView, viewFor tableColumn: NSTableColumn?, row: Int) -> NSView? {
        let finding = findings[row]
        let rowView = NSView()

        let check = NSButton(checkboxWithTitle: "", target: self, action: #selector(toggleFinding(_:)))
        check.tag = row
        check.state = finding.isSelected ? .on : .off

        let badge = label(badgeText(finding.category), size: 9, weight: .bold, color: badgeColor(finding.category))
        badge.alignment = .center
        badge.wantsLayer = true
        badge.layer?.backgroundColor = badgeColor(finding.category).withAlphaComponent(0.12).cgColor
        badge.layer?.cornerRadius = 8

        let name = label(finding.url.lastPathComponent, size: 12, weight: .medium)
        name.lineBreakMode = .byTruncatingMiddle
        let path = label(finding.url.deletingLastPathComponent().path, size: 9, color: .secondaryLabelColor)
        path.lineBreakMode = .byTruncatingMiddle
        let fileText = stack([name, path], orientation: .vertical, spacing: 4)

        let reason = label(finding.reason, size: 11, weight: .medium)
        let detail = label(finding.detail, size: 9, color: .secondaryLabelColor)
        detail.lineBreakMode = .byTruncatingTail
        let reasonText = stack([reason, detail], orientation: .vertical, spacing: 4)

        let size = label(formatBytes(finding.size), size: 10, color: .secondaryLabelColor)
        size.alignment = .right

        let line = stack([check, badge, fileText, reasonText, size], spacing: 12)
        rowView.addSubview(line)
        badge.translatesAutoresizingMaskIntoConstraints = false
        fileText.translatesAutoresizingMaskIntoConstraints = false
        reasonText.translatesAutoresizingMaskIntoConstraints = false
        size.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            badge.widthAnchor.constraint(equalToConstant: 42),
            badge.heightAnchor.constraint(equalToConstant: 31),
            fileText.widthAnchor.constraint(greaterThanOrEqualToConstant: 190),
            reasonText.widthAnchor.constraint(greaterThanOrEqualToConstant: 220),
            size.widthAnchor.constraint(equalToConstant: 72),
            line.leadingAnchor.constraint(equalTo: rowView.leadingAnchor, constant: 13),
            line.trailingAnchor.constraint(equalTo: rowView.trailingAnchor, constant: -13),
            line.centerYAnchor.constraint(equalTo: rowView.centerYAnchor)
        ])
        return rowView
    }

    @objc private func toggleFinding(_ sender: NSButton) {
        guard findings.indices.contains(sender.tag) else { return }
        findings[sender.tag].isSelected = sender.state == .on
        organizeButton.isEnabled = findings.contains(where: \.isSelected)
        let selectedSize = findings.filter(\.isSelected).reduce(Int64(0)) { $0 + $1.size }
        statusLabel.stringValue = findings.contains(where: \.isSelected)
            ? "已选择 \(findings.filter(\.isSelected).count) 项 · \(formatBytes(selectedSize))"
            : "体检完成 · 勾选后可安全整理"
    }

    private func setBusy(_ busy: Bool, message: String) {
        progressIndicator.isHidden = !busy
        if busy { progressIndicator.startAnimation(nil) } else { progressIndicator.stopAnimation(nil) }
        chooseButton.isEnabled = !busy
        organizeButton.isEnabled = !busy && findings.contains(where: \.isSelected)
        undoButton.isEnabled = !busy
        statusLabel.stringValue = message
    }

    private func showError(_ title: String, detail: String) {
        let alert = NSAlert()
        alert.messageText = title
        alert.informativeText = detail
        alert.alertStyle = .warning
        alert.runModal()
    }

    private func formatBytes(_ bytes: Int64) -> String {
        ByteCountFormatter.string(fromByteCount: bytes, countStyle: .file)
    }

    private func badgeText(_ category: FindingCategory) -> String {
        switch category {
        case .duplicate: return "重复"
        case .installer: return "安装"
        case .unknown: return "待认"
        }
    }

    private func badgeColor(_ category: FindingCategory) -> NSColor {
        switch category {
        case .duplicate: return NSColor(calibratedRed: 0.83, green: 0.34, blue: 0.26, alpha: 1)
        case .installer: return NSColor(calibratedRed: 0.72, green: 0.48, blue: 0.17, alpha: 1)
        case .unknown: return NSColor(calibratedRed: 0.48, green: 0.43, blue: 0.22, alpha: 1)
        }
    }

    private func label(_ text: String, size: CGFloat, weight: NSFont.Weight = .regular, color: NSColor = .labelColor) -> NSTextField {
        let field = NSTextField(labelWithString: text)
        field.font = NSFont.systemFont(ofSize: size, weight: weight)
        field.textColor = color
        field.translatesAutoresizingMaskIntoConstraints = false
        return field
    }

    private func stack(_ views: [NSView], orientation: NSUserInterfaceLayoutOrientation = .horizontal, spacing: CGFloat = 8) -> NSStackView {
        let view = NSStackView(views: views)
        view.orientation = orientation
        view.spacing = spacing
        view.alignment = orientation == .horizontal ? .centerY : .leading
        view.translatesAutoresizingMaskIntoConstraints = false
        return view
    }

    private func separator() -> NSBox {
        let box = NSBox()
        box.boxType = .separator
        box.translatesAutoresizingMaskIntoConstraints = false
        return box
    }

    private func actionButton(_ title: String, target: AnyObject, action: Selector) -> NSButton {
        let button = NSButton(title: title, target: target, action: action)
        button.bezelStyle = .rounded
        button.controlSize = .large
        button.keyEquivalent = title == "一键安全整理" ? "\r" : ""
        return button
    }

    private func secondaryButton(_ title: String, target: AnyObject, action: Selector) -> NSButton {
        let button = NSButton(title: title, target: target, action: action)
        button.bezelStyle = .rounded
        return button
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
