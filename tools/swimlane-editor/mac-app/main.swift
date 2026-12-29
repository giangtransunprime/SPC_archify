// SPC Flowchart: a small macOS shell around the offline editor (editor.html in Resources).
// It adds what a web page cannot do alone: native dialogs for alert, confirm and prompt, a save
// panel for downloads, an open panel for the file input, a print panel for the archify page,
// a menu bar with the usual shortcuts, and opening JSON files from Finder.
import Cocoa
import WebKit
import UniformTypeIdentifiers

// The template library is one JSON file shared with the MCP server:
// ~/Library/Application Support/SPC Flowchart/library.json (or the path in SPC_FLOWCHART_LIBRARY).
final class LibraryHandler: NSObject, WKScriptMessageHandlerWithReply {
    static var fileURL: URL {
        if let p = ProcessInfo.processInfo.environment["SPC_FLOWCHART_LIBRARY"], !p.isEmpty { return URL(fileURLWithPath: p) }
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first ?? FileManager.default.temporaryDirectory
        return base.appendingPathComponent("SPC Flowchart/library.json")
    }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        guard let d = message.body as? [String: Any], let op = d["op"] as? String else { replyHandler(nil, "bad message"); return }
        let url = d["file"] as? String == "knowledge" ? LibraryHandler.fileURL.deletingLastPathComponent().appendingPathComponent("knowledge.json") : LibraryHandler.fileURL   // the two files the page may name
        if op == "read" {
            replyHandler((try? String(contentsOf: url, encoding: .utf8)) ?? "", nil)
        } else if op == "write", let text = d["text"] as? String {
            do {
                try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
                try text.write(to: url, atomically: true, encoding: .utf8)
                replyHandler("ok", nil)
            } catch { replyHandler(nil, error.localizedDescription) }
        } else if op == "path" {
            replyHandler(url.path, nil)
        } else { replyHandler(nil, "unknown op") }
    }
}

/// Copies of the projects outside the web view: <root>/<project id>/<yyyy-MM-dd_HH>.spcproj.json, one file an hour at most.
/// Kept per project: the 24 newest, and the last one of each of the 30 newest days.
enum BackupStore {
    struct Refused: LocalizedError { var errorDescription: String? { "tên bản sao lưu không hợp lệ" } }
    private static let queue = DispatchQueue(label: "spc.backup")
    static var root: URL {
        if let p = ProcessInfo.processInfo.environment["SPC_FLOWCHART_BACKUP"], !p.isEmpty { return URL(fileURLWithPath: p) }
        return LibraryHandler.fileURL.deletingLastPathComponent().appendingPathComponent("Sao lưu")
    }
    static func run(_ work: @escaping () throws -> Any, _ reply: @escaping (Any?, String?) -> Void) {
        queue.async {
            do { let r = try work(); DispatchQueue.main.async { reply(r, nil) } }
            catch { let m = error.localizedDescription; DispatchQueue.main.async { reply(nil, m) } }
        }
    }
    private static func folder(_ id: String) throws -> URL {
        guard id.range(of: "^[A-Za-z0-9_-]{1,80}$", options: .regularExpression) != nil else { throw Refused() }
        return root.appendingPathComponent(id)
    }
    private static func files(_ dir: URL) -> [String] {   // newest first
        ((try? FileManager.default.contentsOfDirectory(atPath: dir.path)) ?? []).filter { $0.range(of: "^\\d{4}-\\d{2}-\\d{2}_\\d{2}\\.spcproj\\.json$", options: .regularExpression) != nil }.sorted(by: >)
    }
    static func write(_ id: String, _ text: String) throws {
        let dir = try folder(id), stamp = DateFormatter()
        stamp.locale = Locale(identifier: "en_US_POSIX"); stamp.dateFormat = "yyyy-MM-dd_HH"
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        try text.write(to: dir.appendingPathComponent(stamp.string(from: Date()) + ".spcproj.json"), atomically: true, encoding: .utf8)
        let all = files(dir); var days: [String] = [], keep = Set(all.prefix(24))
        for f in all where !days.contains(String(f.prefix(10))) { days.append(String(f.prefix(10))); if days.count <= 30 { keep.insert(f) } }
        for f in all where !keep.contains(f) { try? FileManager.default.removeItem(at: dir.appendingPathComponent(f)) }
    }
    static func list(_ names: Bool) -> [[String: Any]] {
        let ids = ((try? FileManager.default.contentsOfDirectory(atPath: root.path)) ?? []).filter { (try? folder($0)) != nil }
        let all: [[String: Any]] = ids.compactMap { id in
            let dir = root.appendingPathComponent(id), list = files(dir)
            guard let first = list.first else { return nil }
            var e: [String: Any] = ["id": id, "files": list.map { f -> [String: Any] in ["name": f, "mtime": ((try? FileManager.default.attributesOfItem(atPath: dir.appendingPathComponent(f).path)[.modificationDate]) as? Date)?.timeIntervalSince1970 ?? 0] }]
            if names, let data = try? Data(contentsOf: dir.appendingPathComponent(first)), let j = try? JSONSerialization.jsonObject(with: data) as? [String: Any] { e["name"] = j["name"] as? String ?? "" }
            return e
        }
        let at = { (e: [String: Any]) in ((e["files"] as? [[String: Any]])?.first?["mtime"] as? Double) ?? 0 }
        return all.sorted { at($0) > at($1) }
    }
    static func read(_ id: String, _ file: String) throws -> String {
        let dir = try folder(id); guard files(dir).contains(file) else { throw Refused() }
        return try String(contentsOf: dir.appendingPathComponent(file), encoding: .utf8)
    }
}

// Open, save and watch real files for the editor: the page asks, this answers (WKScriptMessageHandlerWithReply).
final class FileHandler: NSObject, WKScriptMessageHandlerWithReply {
    var window: () -> NSWindow? = { nil }
    private func mtime(_ url: URL) -> Double {
        ((try? FileManager.default.attributesOfItem(atPath: url.path)[.modificationDate]) as? Date)?.timeIntervalSince1970 ?? -1
    }
    /// What the page gets for a file: text, or base64 for the kinds that are not text (pictures, spreadsheets).
    func entry(_ url: URL) -> [String: Any]? {
        guard let data = try? Data(contentsOf: url), data.count < 80_000_000 else { return nil }
        var e: [String: Any] = ["path": url.path, "name": url.lastPathComponent, "mtime": mtime(url)]
        if FileHandler.binary.contains(url.pathExtension.lowercased()) { e["b64"] = data.base64EncodedString() }
        else if let text = String(data: data, encoding: .utf8) { e["text"] = text }
        else { return nil }
        return e
    }
    static let binary: Set<String> = ["png", "xlsx", "xlsm", "xls", "csv", "tsv"]
    static let readable: [UTType] = [.json, .xml, .png, .svg, .commaSeparatedText, .tabSeparatedText, .plainText] + ["drawio", "xlsx", "xlsm", "xls", "mmd", "mermaid", "md", "sql", "dbml"].compactMap { UTType(filenameExtension: $0) }

    // The page may only touch files the user picked in a panel or opened from Finder. The list is kept between runs;
    // a file linked before this rule existed is asked about once.
    private static let key = "allowedFiles"
    private var refused: Set<String> = []
    private var waiting: [String: [(Bool) -> Void]] = [:]
    private func clean(_ path: String) -> String { URL(fileURLWithPath: path).standardizedFileURL.path }
    func allow(_ url: URL) {
        let path = clean(url.path)
        var list = (UserDefaults.standard.stringArray(forKey: FileHandler.key) ?? []).filter { $0 != path }
        list.append(path)
        UserDefaults.standard.set(Array(list.suffix(1000)), forKey: FileHandler.key)
        refused.remove(path)
    }
    private func permitted(_ raw: String, _ done: @escaping (Bool) -> Void) {
        let path = clean(raw)
        if (UserDefaults.standard.stringArray(forKey: FileHandler.key) ?? []).contains(path) { done(true); return }
        guard !refused.contains(path), let w = window() else { done(false); return }
        if waiting[path] != nil { waiting[path]?.append(done); return }
        waiting[path] = [done]
        let alert = NSAlert()
        alert.messageText = "Cho phép đọc và ghi tệp \((path as NSString).lastPathComponent)?"
        alert.informativeText = "Dự án đang mở lưu vào tệp này:\n\(path)\n\nỨng dụng chỉ hỏi một lần cho mỗi tệp."
        alert.addButton(withTitle: "Cho phép")
        alert.addButton(withTitle: "Không")
        alert.beginSheetModal(for: w) { r in
            let ok = r == .alertFirstButtonReturn
            if ok { self.allow(URL(fileURLWithPath: path)) } else { self.refused.insert(path) }
            let calls = self.waiting.removeValue(forKey: path) ?? []
            calls.forEach { $0(ok) }
        }
    }
    private let noAccess = "ứng dụng chưa được phép dùng tệp này. Hãy mở tệp bằng lệnh Mở hoặc lưu bằng Lưu thành"
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        guard let d = message.body as? [String: Any], let op = d["op"] as? String else { replyHandler(nil, "bad message"); return }
        switch op {
        case "open":
            let panel = NSOpenPanel()
            panel.allowsMultipleSelection = true
            panel.allowedContentTypes = FileHandler.readable
            let done: (NSApplication.ModalResponse) -> Void = { r in
                guard r == .OK else { replyHandler([], nil); return }
                panel.urls.forEach(self.allow)
                let list = panel.urls.compactMap { self.entry($0) }
                if list.isEmpty { replyHandler(nil, "tệp không đọc được") } else { replyHandler(list, nil) }
            }
            if let w = window() { panel.beginSheetModal(for: w, completionHandler: done) } else { done(panel.runModal()) }
        case "saveAs":
            let panel = NSSavePanel()
            panel.nameFieldStringValue = (d["name"] as? String) ?? "du-an.spcproj.json"
            panel.allowedContentTypes = [.json]
            panel.canCreateDirectories = true
            let text = (d["text"] as? String) ?? ""
            let done: (NSApplication.ModalResponse) -> Void = { r in
                guard r == .OK, let url = panel.url else { replyHandler(nil, nil); return }
                do { try text.write(to: url, atomically: true, encoding: .utf8); self.allow(url); replyHandler(["path": url.path, "mtime": self.mtime(url)], nil) }
                catch { replyHandler(nil, error.localizedDescription) }
            }
            if let w = window() { panel.beginSheetModal(for: w, completionHandler: done) } else { done(panel.runModal()) }
        case "write":
            guard let path = d["path"] as? String, let text = d["text"] as? String else { replyHandler(nil, "bad args"); return }
            permitted(path) { ok in
                guard ok else { replyHandler(nil, self.noAccess); return }
                do { try text.write(to: URL(fileURLWithPath: path), atomically: true, encoding: .utf8); replyHandler(self.mtime(URL(fileURLWithPath: path)), nil) }
                catch { replyHandler(nil, error.localizedDescription) }
            }
        case "read":
            guard let path = d["path"] as? String else { replyHandler(nil, "bad args"); return }
            permitted(path) { ok in ok ? replyHandler(self.entry(URL(fileURLWithPath: path)) ?? NSNull(), nil) : replyHandler(nil, self.noAccess) }
        case "stat":
            guard let path = d["path"] as? String else { replyHandler(nil, "bad args"); return }
            permitted(path) { ok in ok ? replyHandler(self.mtime(URL(fileURLWithPath: path)), nil) : replyHandler(nil, self.noAccess) }
        case "widen":   // side-by-side needs room: grow the window to at least 1500 pt, kept on screen
            if let w = window(), let screen = w.screen ?? NSScreen.main {
                var f = w.frame; let vis = screen.visibleFrame
                f.size.width = min(max(f.width, 1500), vis.width)
                f.origin.x = max(vis.minX, min(f.origin.x, vis.maxX - f.width))
                w.setFrame(f, display: true, animate: true)
            }
            replyHandler("ok", nil)
        case "pick":   // the path of any file, for a link; the file itself is not read
            let panel = NSOpenPanel()
            panel.allowsMultipleSelection = false
            let done: (NSApplication.ModalResponse) -> Void = { r in replyHandler(r == .OK ? panel.url?.path : nil, nil) }
            if let w = window() { panel.beginSheetModal(for: w, completionHandler: done) } else { done(panel.runModal()) }
        case "url":    // a link that leaves the project: pages go to the browser, documents to their program, anything else is only shown in Finder
            guard let text = d["url"] as? String, let url = URL(string: text), let scheme = url.scheme?.lowercased() else { replyHandler("bad", nil); return }
            if ["http", "https", "mailto", "tel"].contains(scheme) { NSWorkspace.shared.open(url); replyHandler("ok", nil); return }
            guard url.isFileURL, (url.host ?? "").isEmpty else { replyHandler("bad", nil); return }
            let file = URL(fileURLWithPath: url.path)
            guard FileManager.default.fileExists(atPath: file.path) else { replyHandler("missing", nil); return }
            let documents: Set<String> = ["pdf", "doc", "docx", "xls", "xlsx", "csv", "ppt", "pptx", "txt", "md", "rtf", "pages", "numbers", "key", "png", "jpg", "jpeg", "gif", "heic", "tiff", "drawio"]
            if documents.contains(file.pathExtension.lowercased()) { NSWorkspace.shared.open(file) } else { NSWorkspace.shared.activateFileViewerSelecting([file]) }
            replyHandler("ok", nil)
        case "copyPng":   // a picture of the diagram for the clipboard
            guard let text = d["b64"] as? String, let data = Data(base64Encoded: text), let image = NSImage(data: data) else { replyHandler(["error": "ảnh không đọc được"], nil); return }
            let board = NSPasteboard.general
            board.clearContents()
            board.declareTypes([.png, .tiff], owner: nil)
            board.setData(data, forType: .png)
            if let tiff = image.tiffRepresentation { board.setData(tiff, forType: .tiff) }
            replyHandler(["ok": true], nil)
        case "backup":   // copies of the projects, see BackupStore; the page names a project, never a path
            guard let id = d["id"] as? String, let text = d["text"] as? String else { replyHandler(nil, "bad args"); return }
            BackupStore.run({ try BackupStore.write(id, text); return "ok" }, replyHandler)
        case "backups":
            let names = d["names"] as? Bool ?? false
            BackupStore.run({ BackupStore.list(names) }, replyHandler)
        case "backupRead":
            guard let id = d["id"] as? String, let file = d["file"] as? String else { replyHandler(nil, "bad args"); return }
            BackupStore.run({ try BackupStore.read(id, file) }, replyHandler)
        case "backupReveal":
            try? FileManager.default.createDirectory(at: BackupStore.root, withIntermediateDirectories: true)
            NSWorkspace.shared.open(BackupStore.root)
            replyHandler("ok", nil)
        case "fullscreen":
            (NSApp.delegate as? AppDelegate)?.toggleFull(nil)
            replyHandler("ok", nil)
        case "reveal":
            guard let path = d["path"] as? String else { replyHandler(nil, "bad args"); return }
            permitted(path) { ok in
                if ok { NSWorkspace.shared.activateFileViewerSelecting([URL(fileURLWithPath: path)]) }
                replyHandler("ok", nil)
            }
        default: replyHandler(nil, "unknown op")
        }
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, WKDownloadDelegate {
    var window: NSWindow!
    var web: WKWebView!
    var loaded = false
    static let anySpace: NSWindow.CollectionBehavior = [.moveToActiveSpace, .fullScreenAuxiliary]
    var recover = false, lastLoss: Date?
    var queuedFiles: [URL] = []
    var printers: [WKWebView] = []
    var printDelegates: [PrintLoader] = []
    var closing = false

    /// Keep a window whole on one screen: a frame that straddles two displays, or is taller than its screen, loses its top (the toolbar) off-screen.
    func clampToOneScreen(_ f: NSRect) -> NSRect {
        let scr = NSScreen.screens.max(by: { $0.frame.intersection(f).width * $0.frame.intersection(f).height < $1.frame.intersection(f).width * $1.frame.intersection(f).height }) ?? NSScreen.main
        guard let vf = scr?.visibleFrame else { return f }
        var r = f
        r.size.width = min(r.width, vf.width); r.size.height = min(r.height, vf.height)
        r.origin.x = min(max(r.minX, vf.minX), vf.maxX - r.width)
        r.origin.y = min(max(r.minY, vf.minY), vf.maxY - r.height)
        return r
    }

    /// The green button fills the screen the window is on, never more.
    func windowWillUseStandardFrame(_ window: NSWindow, defaultFrame: NSRect) -> NSRect {
        return (window.screen ?? NSScreen.main)?.visibleFrame ?? defaultFrame
    }

    /// Snap beside the Claude Code window in front: same top and height, starting at its right edge and filling the rest of that screen.
    func frameBesideClaude() -> NSRect? {
        guard let primary = NSScreen.screens.first,
              let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] else { return nil }
        for w in list {   // front to back: the first Claude window is the one the user is working in
            guard (w[kCGWindowLayer as String] as? Int) == 0, let owner = w[kCGWindowOwnerName as String] as? String, owner.contains("Claude"), owner != "SPC Flowchart",
                  let b = w[kCGWindowBounds as String] as? [String: CGFloat], (b["Width"] ?? 0) > 250, (b["Height"] ?? 0) > 250 else { continue }
            let r = NSRect(x: b["X"] ?? 0, y: primary.frame.height - (b["Y"] ?? 0) - (b["Height"] ?? 0), width: b["Width"] ?? 0, height: b["Height"] ?? 0)
            guard let scr = NSScreen.screens.max(by: { $0.frame.intersection(r).width * $0.frame.intersection(r).height < $1.frame.intersection(r).width * $1.frame.intersection(r).height }),
                  scr.frame.intersects(r) else { return nil }
            let free = scr.visibleFrame.maxX - r.maxX
            if free >= 520 { return NSRect(x: r.maxX, y: r.minY, width: free, height: r.height) }
            return nil   // Claude fills the screen: fall back to the screen choice below
        }
        return nil
    }

    /// The screen to open on: where the biggest Claude window sits (the external monitor in the usual setup), else any non-built-in screen, else the pointer's screen.
    func targetScreen() -> NSScreen? {
        let screens = NSScreen.screens
        if let primary = screens.first,
           let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] {
            var best: (area: CGFloat, rect: NSRect)? = nil
            for w in list {
                guard (w[kCGWindowLayer as String] as? Int) == 0, let owner = w[kCGWindowOwnerName as String] as? String, owner.contains("Claude"),
                      owner != "SPC Flowchart", let b = w[kCGWindowBounds as String] as? [String: CGFloat] else { continue }
                let r = NSRect(x: b["X"] ?? 0, y: primary.frame.height - (b["Y"] ?? 0) - (b["Height"] ?? 0), width: b["Width"] ?? 0, height: b["Height"] ?? 0)
                if best == nil || r.width * r.height > best!.area { best = (r.width * r.height, r) }
            }
            if let r = best?.rect {
                let pick = screens.max(by: { $0.frame.intersection(r).width * $0.frame.intersection(r).height < $1.frame.intersection(r).width * $1.frame.intersection(r).height })
                if let pick = pick, pick.frame.intersects(r) { return pick }
            }
        }
        if let ext = screens.first(where: { !$0.localizedName.contains("Built-in") && !$0.localizedName.contains("Built‑in") }) { return ext }
        return screens.first(where: { NSMouseInRect(NSEvent.mouseLocation, $0.frame, false) }) ?? NSScreen.main
    }

    func applicationDidFinishLaunching(_ note: Notification) {
        NSApp.setActivationPolicy(.regular)
        buildMenu()
        let config = WKWebViewConfiguration()
        if #available(macOS 12.3, *) { config.preferences.isElementFullscreenEnabled = true }   // for the presentation
        config.userContentController.add(self, name: "spcPrint")
        config.userContentController.addScriptMessageHandler(libraryHandler, contentWorld: .page, name: "spcLib")
        fileHandler.window = { [weak self] in self?.window }
        config.userContentController.addScriptMessageHandler(fileHandler, contentWorld: .page, name: "spcFile")
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.setValue(false, forKey: "drawsBackground")
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1400, height: 880),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: false)
        window.title = "SPC Flowchart"
        window.titlebarAppearsTransparent = true
        window.delegate = self
        window.contentView = web
        window.minSize = NSSize(width: 360, height: 300)
        window.setFrameAutosaveName("SPCFlowchartMain")
        // open on the Space and screen the user is working on (also over a full-screen app such as the Claude window), never on another Space
        window.collectionBehavior = AppDelegate.anySpace
        if !window.setFrameUsingName("SPCFlowchartMain") { window.center() }
        if let f = frameBesideClaude() { window.setFrame(f, display: false) }
        else if let vf = targetScreen()?.visibleFrame, !vf.contains(NSPoint(x: window.frame.midX, y: window.frame.midY)) {
            var f = window.frame
            f.size.width = min(f.size.width, vf.width - 40); f.size.height = min(f.size.height, vf.height - 40)
            f.origin = NSPoint(x: vf.midX - f.width / 2, y: vf.midY - f.height / 2)
            window.setFrame(f, display: false)
        }
        window.setFrame(clampToOneScreen(window.frame), display: false)
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        if let url = Bundle.main.url(forResource: "editor", withExtension: "html") {
            web.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    // MARK: Leaving. Work is always kept inside the app; the question is only about the linked file on disk
    func askIfDirty(_ done: @escaping (Bool) -> Void) {
        guard loaded else { done(true); return }
        page("return window.spcQuitState ? await spcQuitState() : ''") { [weak self] value in
            guard let self = self, let state = value as? String, !state.isEmpty else { done(true); return }
            let alert = NSAlert()
            if state == "!" {
                alert.messageText = "Thoát mà chưa lưu?"
                alert.informativeText = "Chưa lưu được dự án vào bộ nhớ của ứng dụng. Thoát bây giờ sẽ mất các thay đổi mới nhất."
                alert.addButton(withTitle: "Ở lại")
                alert.addButton(withTitle: "Thoát không lưu")
                alert.beginSheetModal(for: self.window) { done($0 == .alertSecondButtonReturn) }
                return
            }
            alert.messageText = "Lưu vào \(state) trước khi thoát?"
            alert.informativeText = "Tệp chưa có các thay đổi mới nhất. Nếu không lưu, các thay đổi vẫn được giữ trong ứng dụng."
            alert.addButton(withTitle: "Lưu rồi thoát")
            alert.addButton(withTitle: "Thoát, giữ trong ứng dụng")
            alert.addButton(withTitle: "Ở lại")
            alert.beginSheetModal(for: self.window) { answer in
                if answer == .alertSecondButtonReturn { done(true); return }
                guard answer == .alertFirstButtonReturn else { done(false); return }
                self.page("return await spcQuitSave()") { done(($0 as? Bool) == true) }   // a file changed elsewhere is asked about in the page, so the app stays
            }
        }
    }
    /// Runs an async script in the page and waits for its value; nil when it failed.
    func page(_ code: String, _ args: [String: Any] = [:], _ done: @escaping (Any?) -> Void = { _ in }) {
        web.callAsyncJavaScript(code, arguments: args, in: nil, in: .page) { r in
            if case .success(let v) = r { done(v) } else { done(nil) }
        }
    }
    func windowShouldClose(_ sender: NSWindow) -> Bool {
        if closing { return true }
        askIfDirty { [weak self] ok in
            guard ok, let self = self else { return }
            self.closing = true
            sender.close()
        }
        return false
    }
    func applicationShouldTerminate(_ app: NSApplication) -> NSApplication.TerminateReply {
        if closing { return .terminateNow }
        askIfDirty { [weak self] ok in
            if ok { self?.closing = true }
            NSApp.reply(toApplicationShouldTerminate: ok)
        }
        return .terminateLater
    }
    func applicationSupportsSecureRestorableState(_ app: NSApplication) -> Bool { true }

    // MARK: Opening files from Finder
    func application(_ application: NSApplication, open urls: [URL]) {
        urls.forEach(fileHandler.allow)
        if loaded { openFiles(urls) } else { queuedFiles += urls }
    }
    func openFiles(_ urls: [URL]) {
        let list = urls.compactMap { fileHandler.entry($0) }
        if !list.isEmpty { page("await spcOpenEntries(list)", ["list": list]) }
        if list.count < urls.count { js("say('Có tệp không đọc được', true)") }
    }
    /// The window may open over another app's full screen, and macOS does not let such a window have a full screen of its own: the two are exchanged for as long as it lasts.
    @objc func toggleFull(_ sender: Any?) {
        if !window.styleMask.contains(.fullScreen) { window.collectionBehavior = [.fullScreenPrimary] }
        window.toggleFullScreen(nil)
    }
    func windowDidExitFullScreen(_ notification: Notification) { window.collectionBehavior = AppDelegate.anySpace }
    func windowDidFailToEnterFullScreen(_ window: NSWindow) { window.collectionBehavior = AppDelegate.anySpace }

    /// macOS can close the page behind the window (little memory, an error in WebKit). Without this the window stays white. The work was kept as it was made, so the last project is opened again.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        loaded = false
        if let last = lastLoss, Date().timeIntervalSince(last) < 20 {
            let alert = NSAlert()
            alert.messageText = "Phần hiển thị vừa dừng hai lần liên tiếp"
            alert.informativeText = "Dự án đã được giữ trong ứng dụng. Hãy thoát rồi mở lại SPC Flowchart."
            alert.beginSheetModal(for: window)
            return
        }
        lastLoss = Date(); recover = true
        if let url = Bundle.main.url(forResource: "editor", withExtension: "html") { webView.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent()) }
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        loaded = true
        if recover {
            recover = false
            page("const last = (await recentProjects())[0]; if (last) { await openFromHome(last.id); say('Phần hiển thị vừa được nạp lại. Dự án mở ở lần lưu tự động gần nhất.'); }")
        }
        if !queuedFiles.isEmpty { openFiles(queuedFiles) }
        queuedFiles = []
    }

    // MARK: Navigation and downloads
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if action.shouldPerformDownload { decisionHandler(.download); return }
        if let url = action.request.url, url.scheme == "http" || url.scheme == "https" {
            NSWorkspace.shared.open(url)
            decisionHandler(.cancel); return
        }
        decisionHandler(.allow)
    }
    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        decisionHandler(response.canShowMIMEType ? .allow : .download)
    }
    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = suggestedFilename
        panel.canCreateDirectories = true
        panel.directoryURL = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask).first
        panel.beginSheetModal(for: window) { result in
            if result == .OK, let url = panel.url {
                try? FileManager.default.removeItem(at: url)
                completionHandler(url)
            } else { completionHandler(nil) }
        }
    }
    func downloadDidFinish(_ download: WKDownload) {
        web.evaluateJavaScript("say('Đã lưu tệp')", completionHandler: nil)
    }
    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        let message = (error as NSError).code == NSUserCancelledError ? "" : "Không lưu được tệp: \(error.localizedDescription)"
        if !message.isEmpty, let data = try? JSONEncoder().encode(message) {
            web.evaluateJavaScript("say(\(String(decoding: data, as: UTF8.self)), true)", completionHandler: nil)
        }
    }

    // MARK: Native dialogs for alert, confirm, prompt and the file input
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = NSAlert(); alert.messageText = message; alert.addButton(withTitle: "OK")
        alert.beginSheetModal(for: window) { _ in completionHandler() }
    }
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = NSAlert(); alert.messageText = message
        alert.addButton(withTitle: "OK"); alert.addButton(withTitle: "Hủy")
        alert.beginSheetModal(for: window) { completionHandler($0 == .alertFirstButtonReturn) }
    }
    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let alert = NSAlert(); alert.messageText = prompt
        let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 300, height: 24))
        field.stringValue = defaultText ?? ""
        alert.accessoryView = field
        alert.addButton(withTitle: "OK"); alert.addButton(withTitle: "Hủy")
        alert.window.initialFirstResponder = field
        alert.beginSheetModal(for: window) { completionHandler($0 == .alertFirstButtonReturn ? field.stringValue : nil) }
    }
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.allowedContentTypes = FileHandler.readable + [.image]
        panel.beginSheetModal(for: window) { completionHandler($0 == .OK ? panel.urls : nil) }
    }

    let libraryHandler = LibraryHandler()
    let fileHandler = FileHandler()

    // MARK: Printing the archify page
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "spcPrint" else { return }
        // The page sends either the HTML alone (landscape, default paper) or {html, paperW, paperH, landscape} with the paper in millimetres.
        var html = ""
        var paper: NSSize? = nil
        var landscape = true
        if let s = message.body as? String { html = s }
        else if let d = message.body as? [String: Any] {
            html = (d["html"] as? String) ?? ""
            if let w = (d["paperW"] as? NSNumber)?.doubleValue, let h = (d["paperH"] as? NSNumber)?.doubleValue, w > 0, h > 0 {
                paper = NSSize(width: w * 72.0 / 25.4, height: h * 72.0 / 25.4)
            }
            if let l = d["landscape"] as? Bool { landscape = l }
        }
        if html.isEmpty { return }
        let file = FileManager.default.temporaryDirectory.appendingPathComponent("spc-flowchart-print-\(UUID().uuidString).html")
        do { try html.write(to: file, atomically: true, encoding: .utf8) } catch { return }
        let printer = WKWebView(frame: NSRect(x: 0, y: 0, width: 1100, height: 780))
        let loader = PrintLoader(file: file) { [weak self] view in
            guard let self = self else { return }
            let info = (NSPrintInfo.shared.copy() as? NSPrintInfo) ?? NSPrintInfo.shared
            if let paper = paper { info.paperSize = paper }
            info.orientation = landscape ? .landscape : .portrait
            if paper != nil { info.topMargin = 0; info.bottomMargin = 0; info.leftMargin = 0; info.rightMargin = 0 }   // the page's own @page margin applies
            info.isHorizontallyCentered = true
            info.horizontalPagination = .fit
            info.verticalPagination = .automatic
            let op = view.printOperation(with: info)
            op.view?.frame = NSRect(x: 0, y: 0, width: 1100, height: 780)
            op.showsPrintPanel = true
            op.showsProgressPanel = true
            op.runModal(for: self.window, delegate: nil, didRun: nil, contextInfo: nil)
            self.printers.removeAll { $0 === view }
            self.printDelegates.removeAll { $0.file == file }
            try? FileManager.default.removeItem(at: file)
        }
        printer.navigationDelegate = loader
        printers.append(printer)
        printDelegates.append(loader)
        printer.loadFileURL(file, allowingReadAccessTo: file.deletingLastPathComponent())
    }

    // MARK: Menu bar
    func js(_ code: String) { web.evaluateJavaScript(code, completionHandler: nil) }
    @objc func openFile(_ s: Any?) { js("window.spcOpenFiles ? spcOpenFiles() : document.getElementById('bLoad').click()") }
    @objc func saveFile(_ s: Any?) { js("window.spcSave && spcSave()") }
    @objc func saveFileAs(_ s: Any?) { js("window.spcSaveAs && spcSaveAs()") }
    @objc func toggleSide(_ s: Any?) { js("window.spcToggleSide && spcToggleSide()") }
    @objc func togglePal(_ s: Any?) { js("var h=document.getElementById('start'); if (h && !h.hidden && window.spcToggleHome) spcToggleHome(); else if (window.spcTogglePal) spcTogglePal()") }
    @objc func goHome(_ s: Any?) { js("window.spcHome && spcHome()") }
    @objc func saveJSON(_ s: Any?) { js("document.getElementById('bJson').click()") }
    @objc func printPage(_ s: Any?) { js("document.getElementById('bPdf').click()") }
    @objc func zoomIn(_ s: Any?) { web.pageZoom = min(web.pageZoom + 0.1, 2.0) }
    @objc func zoomOut(_ s: Any?) { web.pageZoom = max(web.pageZoom - 0.1, 0.6) }
    @objc func zoomReset(_ s: Any?) { web.pageZoom = 1.0 }
    @objc func openRepo(_ s: Any?) { if let u = URL(string: "https://github.com/giangtransunprime/SPC_archify") { NSWorkspace.shared.open(u) } }

    // Editing commands go to a text field when one has focus, and otherwise to the editor's own
    // shortcuts (copy, paste and undo of tables and steps), which listen for keydown.
    @objc func edit(_ sender: NSMenuItem) {
        guard let name = sender.representedObject as? String else { return }
        if let key = NSApp.keyWindow, key !== window { NSApp.sendAction(Selector(name + ":"), to: nil, from: nil); return }   // a field in a native dialog
        let probe = "(function(){var a=document.activeElement;while(a&&a.tagName==='IFRAME'&&a.contentDocument)a=a.contentDocument.activeElement;var t=a&&a.tagName;return t==='INPUT'||t==='TEXTAREA'||t==='SELECT'||!!(a&&a.isContentEditable);})()"
        web.evaluateJavaScript(probe) { [weak self] result, _ in
            guard let self = self else { return }
            if (result as? Bool) == true {
                NSApp.sendAction(Selector(name + ":"), to: nil, from: nil)
            } else {
                let keys = ["cut": "x", "copy": "c", "paste": "v", "selectAll": "a", "undo": "z", "redo": "z"]
                let shift = name == "redo" ? "true" : "false"
                // as in a browser: the key first, then the clipboard event unless the page took the key
                let code = "(function(){return document.dispatchEvent(new KeyboardEvent('keydown',{key:'\(keys[name] ?? "")',metaKey:true,shiftKey:\(shift),bubbles:true,cancelable:true}));})()"
                self.web.evaluateJavaScript(code) { free, _ in
                    if (free as? Bool) == true, ["cut", "copy", "paste"].contains(name) { NSApp.sendAction(Selector(name + ":"), to: self.web, from: nil) }
                }
            }
        }
    }

    func buildMenu() {
        let main = NSMenu()
        func add(_ menu: NSMenu, _ title: String, _ action: Selector?, _ key: String = "", mods: NSEvent.ModifierFlags = .command, target: AnyObject? = nil, rep: String? = nil) {
            let item = NSMenuItem(title: title, action: action, keyEquivalent: key)
            item.keyEquivalentModifierMask = mods
            if let target = target { item.target = target }
            item.representedObject = rep
            menu.addItem(item)
        }
        func submenu(_ title: String, _ build: (NSMenu) -> Void) {
            let item = NSMenuItem(); main.addItem(item)
            let menu = NSMenu(title: title); build(menu); item.submenu = menu
        }
        submenu("SPC Flowchart") { m in
            add(m, "Giới thiệu SPC Flowchart", #selector(NSApplication.orderFrontStandardAboutPanel(_:)))
            m.addItem(.separator())
            add(m, "Ẩn SPC Flowchart", #selector(NSApplication.hide(_:)), "h")
            add(m, "Ẩn các ứng dụng khác", #selector(NSApplication.hideOtherApplications(_:)), "h", mods: [.command, .option])
            m.addItem(.separator())
            add(m, "Thoát SPC Flowchart", #selector(NSApplication.terminate(_:)), "q")
        }
        submenu("Tệp") { m in
            add(m, "Trang chủ", #selector(goHome(_:)), "h", mods: [.command, .shift], target: self)
            m.addItem(.separator())
            add(m, "Mở…", #selector(openFile(_:)), "o", target: self)
            add(m, "Lưu", #selector(saveFile(_:)), "s", target: self)
            add(m, "Lưu thành…", #selector(saveFileAs(_:)), "s", mods: [.command, .shift], target: self)
            add(m, "Xuất JSON", #selector(saveJSON(_:)), "", target: self)
            m.addItem(.separator())
            add(m, "In hoặc lưu PDF…", #selector(printPage(_:)), "p", target: self)
            m.addItem(.separator())
            add(m, "Đóng cửa sổ", #selector(NSWindow.performClose(_:)), "w")
        }
        submenu("Chỉnh sửa") { m in
            add(m, "Hoàn tác", #selector(edit(_:)), "z", target: self, rep: "undo")
            add(m, "Làm lại", #selector(edit(_:)), "z", mods: [.command, .shift], target: self, rep: "redo")
            m.addItem(.separator())
            add(m, "Cắt", #selector(edit(_:)), "x", target: self, rep: "cut")
            add(m, "Sao chép", #selector(edit(_:)), "c", target: self, rep: "copy")
            add(m, "Dán", #selector(edit(_:)), "v", target: self, rep: "paste")
            add(m, "Chọn tất cả", #selector(edit(_:)), "a", target: self, rep: "selectAll")
        }
        submenu("Hiển thị") { m in
            add(m, "Ẩn hoặc hiện bảng thuộc tính", #selector(toggleSide(_:)), "i", mods: [.command, .option], target: self)
            add(m, "Ẩn hoặc hiện bảng hình hoặc thanh bên", #selector(togglePal(_:)), "p", mods: [.command, .option], target: self)
            m.addItem(.separator())
            add(m, "Phóng to giao diện", #selector(zoomIn(_:)), "+", target: self)
            add(m, "Thu nhỏ giao diện", #selector(zoomOut(_:)), "-", target: self)
            add(m, "Cỡ thật", #selector(zoomReset(_:)), "0", target: self)
            m.addItem(.separator())
            add(m, "Vào chế độ toàn màn hình", #selector(toggleFull(_:)), "f", mods: [.command, .control], target: self)
        }
        submenu("Cửa sổ") { m in
            add(m, "Thu nhỏ", #selector(NSWindow.performMiniaturize(_:)), "m")
            add(m, "Phóng to", #selector(NSWindow.performZoom(_:)))
            NSApp.windowsMenu = m
        }
        submenu("Trợ giúp") { m in
            add(m, "Mã nguồn trên GitHub", #selector(openRepo(_:)), target: self)
        }
        NSApp.mainMenu = main
    }
}

// Loads the page to print into an off-screen web view, waits a moment for layout, then hands it over.
final class PrintLoader: NSObject, WKNavigationDelegate {
    let file: URL
    let done: (WKWebView) -> Void
    init(file: URL, done: @escaping (WKWebView) -> Void) { self.file = file; self.done = done }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { [done] in done(webView) }
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.run()
