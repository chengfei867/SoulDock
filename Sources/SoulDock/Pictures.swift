import AVFoundation
import AppKit
import ImageIO
import Quartz
import SoulCore
import UniformTypeIdentifiers

enum Pictures {
    static let invalid = DockError("无法读取形象。请选择图片或含本地 PNG、JPEG、WebP 贴图的 Banana Live2D rig.json。")

    static func encode(_ data: Data, portrait: Bool = false) throws -> String {
        guard data.count <= 28_000_000,
            let source = CGImageSourceCreateWithData(data as CFData, nil),
            let cg = CGImageSourceCreateThumbnailAtIndex(
                source, 0,
                [
                    kCGImageSourceCreateThumbnailFromImageAlways: true,
                    kCGImageSourceThumbnailMaxPixelSize: portrait ? 2048 : 1600,
                    kCGImageSourceCreateThumbnailWithTransform: true,
                ] as CFDictionary)
        else { throw invalid }
        // Encoding a new bitmap removes EXIF and GPS metadata.
        let bitmap = NSBitmapImageRep(cgImage: cg)
        guard
            let output = bitmap.representation(
                using: portrait ? .png : .jpeg, properties: [.compressionFactor: 0.83])
        else { throw invalid }
        return output.base64EncodedString()
    }

    static func read(_ url: URL, limit: Int) throws -> Data {
        let attrs = try url.resourceValues(forKeys: [.fileSizeKey, .isRegularFileKey, .isSymbolicLinkKey])
        guard attrs.isRegularFile == true, attrs.isSymbolicLink != true, let n = attrs.fileSize, n <= limit else {
            throw invalid
        }
        return try Data(contentsOf: url)
    }

    static func pack(_ url: URL) throws -> [String: Any] {
        if url.pathExtension.lowercased() != "json" {
            return ["image": "data:image/png;base64," + (try encode(read(url, limit: 28_000_000), portrait: true))]
        }
        let data = try read(url, limit: 12_000_000)
        guard let rig = try JSONSerialization.jsonObject(with: data) as? [String: Any],
            let parts = rig["parts"] as? [[String: Any]], !parts.isEmpty, parts.count <= 400
        else { throw invalid }
        let base = url.deletingLastPathComponent().resolvingSymlinksInPath().standardizedFileURL
        var textures = [String: String]()
        var bytes = data.count
        var pixels = 0
        for part in parts {
            guard let src = part["src"] as? String,
                !src.isEmpty, src.count < 512, !src.hasPrefix("/"), !src.contains(":"),
                !src.contains("\\"), !src.split(separator: "/").contains("..")
            else { throw invalid }
            if textures[src] != nil { continue }
            let file = base.appendingPathComponent(src).resolvingSymlinksInPath().standardizedFileURL
            guard file.path.hasPrefix(base.path + "/") else { throw invalid }
            let blob = try read(file, limit: 12_000_000)
            bytes += blob.count
            guard bytes <= 44_000_000, let source = CGImageSourceCreateWithData(blob as CFData, nil),
                let type = CGImageSourceGetType(source) as? String,
                let mime = UTType(type)?.preferredMIMEType,
                ["image/png", "image/webp", "image/jpeg"].contains(mime),
                let props = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [String: Any],
                let w = props[kCGImagePropertyPixelWidth as String] as? Int, w > 0, w <= 8192,
                let h = props[kCGImagePropertyPixelHeight as String] as? Int, h > 0, h <= 8192
            else { throw invalid }
            pixels += w * h
            guard pixels < 80_000_000 else { throw invalid }
            textures[src] = "data:\(mime);base64," + blob.base64EncodedString()
        }
        return ["rig": rig, "textures": textures]
    }

    @MainActor static func choose(art: Bool) -> URL? {
        let panel = NSOpenPanel()
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = false
        panel.title = art ? "选择角色图片或 Banana Live2D 的 rig.json" : "选择要发送的图片"
        panel.allowedContentTypes = art ? [.png, .jpeg, .webP, .json] : [.image]
        return panel.runModal() == .OK ? panel.url : nil
    }

    @MainActor static func capture(kind: String, window: NSWindow) async throws -> String? {
        switch kind {
        case "screen":
            let folder = FileManager.default.temporaryDirectory.appendingPathComponent(
                UUID().uuidString, isDirectory: true)
            try FileManager.default.createDirectory(
                at: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
            defer { try? FileManager.default.removeItem(at: folder) }
            let file = folder.appendingPathComponent("selection.png")
            let p = Process()
            p.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture")
            p.arguments = ["-i", "-s", "-x", "-t", "png", file.path]
            window.orderOut(nil)
            defer {
                NSApp.activate(ignoringOtherApps: true)
                window.makeKeyAndOrderFront(nil)
            }
            let status: Int32 = try await withCheckedThrowingContinuation { c in
                p.terminationHandler = { c.resume(returning: $0.terminationStatus) }
                do { try p.run() } catch { c.resume(throwing: error) }
            }
            if status != 0 || !FileManager.default.fileExists(atPath: file.path) { return nil }
            return try encode(read(file, limit: 28_000_000))
        case "camera":
            guard await AVCaptureDevice.requestAccess(for: .video) else {
                throw DockError("请在「隐私与安全性 → 相机」允许 SoulDock 使用相机。")
            }
            guard let picker = IKPictureTaker.pictureTaker() else { throw DockError("相机不可用。") }
            picker.setValue(false, forKey: IKPictureTakerShowRecentPictureKey)
            picker.setValue(false, forKey: IKPictureTakerUpdateRecentPictureKey)
            picker.setValue(false, forKey: IKPictureTakerAllowsFileChoosingKey)
            guard picker.runModal() == NSApplication.ModalResponse.OK.rawValue,
                let data = picker.outputImage()?.tiffRepresentation
            else { return nil }
            return try encode(data)
        case "image":
            guard let u = choose(art: false) else { return nil }
            return try encode(read(u, limit: 28_000_000))
        default: throw invalid
        }
    }
}
