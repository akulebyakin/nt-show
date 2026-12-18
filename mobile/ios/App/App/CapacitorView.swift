import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        NTBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// Registers the app's own plugins with the Capacitor bridge.
class NTBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(DiscoveryPlugin())
    }
}

/// Finds NT Show computers on the local network. The Mac publishes its remote server
/// over Bonjour as `_freeshow._udp` with TXT records ip, ips and name.
@objc(DiscoveryPlugin)
public class DiscoveryPlugin: CAPPlugin, CAPBridgedPlugin, NetServiceBrowserDelegate, NetServiceDelegate {
    public let identifier = "DiscoveryPlugin"
    public let jsName = "Discovery"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise)
    ]

    private var browser: NetServiceBrowser?
    private var resolving: [NetService] = []
    private var found: [String: [String: Any]] = [:]

    @objc func start(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.browser?.stop()
            self.resolving = []
            self.found = [:]
            let browser = NetServiceBrowser()
            browser.delegate = self
            browser.searchForServices(ofType: "_freeshow._udp.", inDomain: "local.")
            self.browser = browser
            call.resolve()
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.browser?.stop()
            self.browser = nil
            self.resolving.forEach { $0.stop() }
            self.resolving = []
            call.resolve()
        }
    }

    public func netServiceBrowser(_ browser: NetServiceBrowser, didFind service: NetService, moreComing: Bool) {
        // only the remote server, not the stage or controller ones
        guard service.name.lowercased().contains("remote") else { return }
        resolving.append(service)
        service.delegate = self
        service.resolve(withTimeout: 8)
    }

    public func netServiceBrowser(_ browser: NetServiceBrowser, didRemove service: NetService, moreComing: Bool) {
        resolving.removeAll { $0 == service }
        found.removeValue(forKey: service.name)
        emit()
    }

    public func netServiceDidResolveAddress(_ sender: NetService) {
        var info: [String: Any] = ["id": sender.name, "port": sender.port, "host": sender.hostName ?? ""]
        if let data = sender.txtRecordData() {
            for (key, value) in NetService.dictionary(fromTXTRecord: data) {
                info[key] = String(data: value, encoding: .utf8) ?? ""
            }
        }
        found[sender.name] = info
        emit()
    }

    private func emit() {
        notifyListeners("change", data: ["services": Array(found.values)])
    }
}
