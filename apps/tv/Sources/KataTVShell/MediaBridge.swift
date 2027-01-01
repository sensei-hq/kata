import Foundation

/// Resolves catalog media references to playable URLs. Local files
/// come from the home daemon; YouTube items stay external (the
/// webview/YouTube app owns them) — the catalog never hosts video.
public protocol KataMediaBridge {
    func playURL(forRelativePath path: String) -> URL
}

public struct LocalDaemonBridge: KataMediaBridge {
    public let baseURL: URL

    public init(baseURL: URL = KataConfig.daemonBaseURL) {
        self.baseURL = baseURL
    }

    public func playURL(forRelativePath path: String) -> URL {
        baseURL
            .appendingPathComponent("media")
            .appendingPathComponent(path)
    }
}
