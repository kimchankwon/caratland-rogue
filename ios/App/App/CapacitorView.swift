import SwiftUI
import Capacitor
import WebKit

final class GameViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        // Web audio follows the silent switch unless the page asks for playback. Only the app asks: the website is unchanged.
        let sound = WKUserScript(
            source: "if (navigator.audioSession) navigator.audioSession.type = 'playback';",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        )
        webView?.configuration.userContentController.addUserScript(sound)
        webView?.scrollView.bounces = false
    }
}

struct CapacitorView: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> CAPBridgeViewController {
        GameViewController()
    }

    func updateUIViewController(_ controller: CAPBridgeViewController, context: Context) {}
}
