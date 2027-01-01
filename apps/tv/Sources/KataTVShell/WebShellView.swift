import SwiftUI
import WebKit

/// WKWebView hosting the Kata PWA. The web app remains the single
/// UI/logic codebase; this wrapper adds the tvOS chrome around it.
#if os(iOS) || os(tvOS)
public struct WebShellView: UIViewRepresentable {
    public let url: URL

    public init(url: URL) {
        self.url = url
    }

    public func makeUIView(context: Context) -> WKWebView {
        let view = WKWebView(frame: .zero)
        view.load(URLRequest(url: url))
        return view
    }

    public func updateUIView(_ uiView: WKWebView, context: Context) {}
}
#elseif os(macOS)
public struct WebShellView: NSViewRepresentable {
    public let url: URL

    public init(url: URL) {
        self.url = url
    }

    public func makeNSView(context: Context) -> WKWebView {
        let view = WKWebView(frame: .zero)
        view.load(URLRequest(url: url))
        return view
    }

    public func updateNSView(_ nsView: WKWebView, context: Context) {}
}
#endif
