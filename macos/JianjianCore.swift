import CryptoKit
import Foundation

enum CoreFindingCategory: String {
    case duplicate
    case installer
    case unknown
}

struct CoreFinding {
    let url: URL
    let category: CoreFindingCategory
    let reason: String
    let selectedByDefault: Bool
}

struct CoreMoveRecord {
    let originalURL: URL
    let quarantineURL: URL
}

enum JianjianCore {
    static func hash(url: URL) throws -> String {
        let data = try Data(contentsOf: url)
        return SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
    }

    static func scan(folder: URL, maxHashSize: Int64 = 120 * 1024 * 1024) throws -> [CoreFinding] {
        let manager = FileManager.default
        let keys: Set<URLResourceKey> = [.isRegularFileKey, .fileSizeKey, .contentModificationDateKey, .isHiddenKey]
        guard let enumerator = manager.enumerator(
            at: folder,
            includingPropertiesForKeys: Array(keys),
            options: [.skipsHiddenFiles, .skipsPackageDescendants]
        ) else { return [] }

        var files: [(url: URL, size: Int64, date: Date)] = []
        for case let url as URL in enumerator {
            if url.pathComponents.contains("拣拣暂存区") {
                if (try? url.resourceValues(forKeys: [.isDirectoryKey]).isDirectory) == true {
                    enumerator.skipDescendants()
                }
                continue
            }
            let values = try url.resourceValues(forKeys: keys)
            guard values.isRegularFile == true, values.isHidden != true else { continue }
            files.append((url, Int64(values.fileSize ?? 0), values.contentModificationDate ?? .distantPast))
        }

        var findings: [CoreFinding] = []
        let bySize = Dictionary(grouping: files.filter { $0.size > 0 }, by: \.size)
        for (_, group) in bySize where group.count > 1 && group[0].size <= maxHashSize {
            let byHash = try Dictionary(grouping: group, by: { try hash(url: $0.url) })
            for (_, identical) in byHash where identical.count > 1 {
                let newest = identical.max(by: { $0.date < $1.date })?.url
                for item in identical {
                    findings.append(CoreFinding(
                        url: item.url,
                        category: .duplicate,
                        reason: "内容完全相同",
                        selectedByDefault: item.url != newest
                    ))
                }
            }
        }

        let existing = Set(findings.map(\.url))
        for file in files where !existing.contains(file.url) {
            let ext = file.url.pathExtension.lowercased()
            if ["dmg", "pkg", "mpkg"].contains(ext) {
                findings.append(CoreFinding(url: file.url, category: .installer, reason: "Mac 安装文件", selectedByDefault: false))
            }
        }
        return findings
    }

    static func moveToQuarantine(_ urls: [URL], root: URL) throws -> [CoreMoveRecord] {
        let manager = FileManager.default
        var moves: [CoreMoveRecord] = []
        for source in urls {
            let quarantineRoot = root.appendingPathComponent("拣拣暂存区", isDirectory: true)
            let parentPath = source.deletingLastPathComponent().resolvingSymlinksInPath().standardizedFileURL.path
            let rootPath = root.resolvingSymlinksInPath().standardizedFileURL.path
            let relativeParent = parentPath == rootPath
                ? ""
                : String(parentPath.dropFirst(rootPath.count + 1))
            let destinationFolder = relativeParent.isEmpty
                ? quarantineRoot
                : quarantineRoot.appendingPathComponent(relativeParent, isDirectory: true)
            try manager.createDirectory(at: destinationFolder, withIntermediateDirectories: true)
            let destination = uniqueURL(in: destinationFolder, name: source.lastPathComponent)
            try manager.moveItem(at: source, to: destination)
            moves.append(CoreMoveRecord(originalURL: source, quarantineURL: destination))
        }
        return moves
    }

    static func undo(_ moves: [CoreMoveRecord]) throws {
        let manager = FileManager.default
        for move in moves.reversed() {
            try manager.createDirectory(at: move.originalURL.deletingLastPathComponent(), withIntermediateDirectories: true)
            let destination = uniqueURL(in: move.originalURL.deletingLastPathComponent(), name: move.originalURL.lastPathComponent)
            try manager.moveItem(at: move.quarantineURL, to: destination)
        }
    }

    private static func uniqueURL(in folder: URL, name: String) -> URL {
        let manager = FileManager.default
        let first = folder.appendingPathComponent(name)
        guard manager.fileExists(atPath: first.path) else { return first }
        let source = URL(fileURLWithPath: name)
        let ext = source.pathExtension
        let stem = source.deletingPathExtension().lastPathComponent
        var index = 1
        while true {
            let candidateName = ext.isEmpty ? "\(stem) (\(index))" : "\(stem) (\(index)).\(ext)"
            let candidate = folder.appendingPathComponent(candidateName)
            if !manager.fileExists(atPath: candidate.path) { return candidate }
            index += 1
        }
    }
}
