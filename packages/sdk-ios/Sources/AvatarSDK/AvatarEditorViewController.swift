///
/// Morphaze Avatar SDK — iOS Integration via WKWebView
///
/// Embeds the avatar editor in a WKWebView. Receives avatar GLB URLs
/// via JavaScript postMessage bridge.
///
/// Usage:
///   let editor = AvatarEditorViewController(subdomain: "myapp")
///   editor.delegate = self
///   present(editor, animated: true)
///
/// Delegate receives:
///   func avatarEditor(_ editor: AvatarEditorViewController, didExportAvatar info: AvatarInfo)
///   func avatarEditor(_ editor: AvatarEditorViewController, didFailWithError error: Error)
///

import UIKit
import WebKit

// MARK: - AvatarInfo

/// Data received when the user exports their avatar from the editor.
public struct AvatarInfo {
    /// GLB download URL (R2-hosted, signed)
    public let url: String

    /// "httpURL" or "dataURL"
    public let urlType: String

    /// Unique avatar identifier
    public let avatarId: String?

    /// Output tier: preview | standard | metahuman_ready
    public let outputTier: String?

    /// File size in bytes
    public let sizeBytes: Int?

    public var isHttpUrl: Bool { urlType == "httpURL" }
}

// MARK: - Delegate Protocol

public protocol AvatarEditorDelegate: AnyObject {
    func avatarEditor(_ editor: AvatarEditorViewController, didExportAvatar info: AvatarInfo)
    func avatarEditor(_ editor: AvatarEditorViewController, didFailWithError error: Error)
}

// MARK: - View Controller

public class AvatarEditorViewController: UIViewController {

    public weak var delegate: AvatarEditorDelegate?

    private let subdomain: String
    private let headless: Bool
    private var webView: WKWebView!

    /// Initialize with your Morphaze project subdomain.
    /// - Parameters:
    ///   - subdomain: Your project subdomain (e.g., "myapp" for myapp.morphaze.com)
    ///   - headless: If true, hides the built-in editor UI (for custom UI)
    public init(subdomain: String, headless: Bool = false) {
        self.subdomain = subdomain
        self.headless = headless
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) {
        fatalError("Use init(subdomain:) instead")
    }

    // MARK: - Lifecycle

    public override func viewDidLoad() {
        super.viewDidLoad()

        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []

        // Inject JavaScript bridge to intercept postMessage from the editor
        let bridgeScript = WKUserScript(
            source: Self.bridgeJavaScript,
            injectionTime: .atDocumentStart,
            forMainFrameOnly: false
        )
        config.userContentController.addUserScript(bridgeScript)
        config.userContentController.add(self, name: "morphazeListener")

        webView = WKWebView(frame: view.bounds, configuration: config)
        webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        webView.navigationDelegate = self
        webView.uiDelegate = self
        view.addSubview(webView)

        var urlString = "https://\(subdomain).morphaze.com/embed/avatar-editor"
        if headless { urlString += "?headless=true" }

        if let url = URL(string: urlString) {
            webView.load(URLRequest(url: url))
        }
    }

    /// Programmatically trigger avatar export.
    public func triggerExport() {
        webView.evaluateJavaScript("""
            window.postMessage({ source: 'morphaze-avatar-sdk-parent', type: 'trigger-export' }, '*');
        """)
    }

    // MARK: - JavaScript Bridge

    /// JS injected at document start to forward postMessage events to native.
    private static let bridgeJavaScript = """
    window.addEventListener('message', function(event) {
        var data = event.data;
        if (data && data.source === 'morphaze-avatar-sdk') {
            window.webkit.messageHandlers.morphazeListener.postMessage(JSON.stringify(data));
        }
    });
    """
}

// MARK: - WKScriptMessageHandler

extension AvatarEditorViewController: WKScriptMessageHandler {

    public func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        guard let jsonString = message.body as? String,
              let data = jsonString.data(using: .utf8),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
        else { return }

        let source = json["source"] as? String
        guard source == "morphaze-avatar-sdk" else { return }

        let eventName = json["eventName"] as? String

        if eventName == "avatar.exported", let exportData = json["data"] as? [String: Any] {
            let info = AvatarInfo(
                url: exportData["url"] as? String ?? "",
                urlType: exportData["urlType"] as? String ?? "httpURL",
                avatarId: exportData["avatarId"] as? String,
                outputTier: exportData["outputTier"] as? String,
                sizeBytes: exportData["sizeBytes"] as? Int
            )
            delegate?.avatarEditor(self, didExportAvatar: info)
        } else if eventName == "editor.error" {
            let errorMsg = (json["data"] as? [String: Any])?["message"] as? String ?? "Unknown error"
            delegate?.avatarEditor(self, didFailWithError: NSError(
                domain: "com.morphaze.avatar-sdk",
                code: -1,
                userInfo: [NSLocalizedDescriptionKey: errorMsg]
            ))
        }
    }
}

// MARK: - WKNavigationDelegate + UIDelegate

extension AvatarEditorViewController: WKNavigationDelegate {
    public func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        decisionHandler(.allow)
    }
}

extension AvatarEditorViewController: WKUIDelegate {
    // Handle camera permission requests from the WebView
    public func webView(
        _ webView: WKWebView,
        requestMediaCapturePermissionFor origin: WKSecurityOrigin,
        initiatedByFrame frame: WKFrameInfo,
        type: WKMediaCaptureType,
        decisionHandler: @escaping (WKPermissionDecision) -> Void
    ) {
        decisionHandler(.grant)
    }
}
