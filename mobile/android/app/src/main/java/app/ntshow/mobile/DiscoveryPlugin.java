package app.ntshow.mobile;

import android.content.Context;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.net.wifi.WifiManager;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Finds NT Show computers on the local network. The Mac publishes its remote server
 * over Bonjour as _freeshow._udp with TXT records ip, ips and name.
 */
@CapacitorPlugin(name = "Discovery")
public class DiscoveryPlugin extends Plugin {

    private static final String TYPE = "_freeshow._udp.";
    private NsdManager nsd;
    private NsdManager.DiscoveryListener listener;
    private WifiManager.MulticastLock lock;
    private final Map<String, JSObject> found = new ConcurrentHashMap<>();

    @PluginMethod
    public void start(PluginCall call) {
        stopDiscovery();
        Context context = getContext();
        nsd = (NsdManager) context.getSystemService(Context.NSD_SERVICE);
        WifiManager wifi = (WifiManager) context.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
        if (wifi != null) {
            lock = wifi.createMulticastLock("ntshow-discovery");
            lock.setReferenceCounted(false);
            lock.acquire();
        }
        found.clear();
        listener = new NsdManager.DiscoveryListener() {
            @Override
            public void onDiscoveryStarted(String type) {}

            @Override
            public void onDiscoveryStopped(String type) {}

            @Override
            public void onStartDiscoveryFailed(String type, int error) {}

            @Override
            public void onStopDiscoveryFailed(String type, int error) {}

            @Override
            public void onServiceFound(NsdServiceInfo info) {
                if (!info.getServiceName().toLowerCase().contains("remote")) return;
                resolve(info);
            }

            @Override
            public void onServiceLost(NsdServiceInfo info) {
                found.remove(info.getServiceName());
                emit();
            }
        };
        nsd.discoverServices(TYPE, NsdManager.PROTOCOL_DNS_SD, listener);
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        stopDiscovery();
        call.resolve();
    }

    private void resolve(NsdServiceInfo info) {
        nsd.resolveService(info, new NsdManager.ResolveListener() {
            @Override
            public void onResolveFailed(NsdServiceInfo serviceInfo, int error) {}

            @Override
            public void onServiceResolved(NsdServiceInfo resolved) {
                JSObject service = new JSObject();
                service.put("id", resolved.getServiceName());
                service.put("port", resolved.getPort());
                if (resolved.getHost() != null) service.put("host", resolved.getHost().getHostAddress());
                for (Map.Entry<String, byte[]> entry : resolved.getAttributes().entrySet()) {
                    if (entry.getValue() != null) service.put(entry.getKey(), new String(entry.getValue(), StandardCharsets.UTF_8));
                }
                found.put(resolved.getServiceName(), service);
                emit();
            }
        });
    }

    private void emit() {
        JSArray services = new JSArray();
        for (JSObject service : found.values()) services.put(service);
        JSObject data = new JSObject();
        data.put("services", services);
        notifyListeners("change", data);
    }

    private void stopDiscovery() {
        if (nsd != null && listener != null) {
            try {
                nsd.stopServiceDiscovery(listener);
            } catch (IllegalArgumentException ignored) {
                // already stopped
            }
        }
        listener = null;
        if (lock != null && lock.isHeld()) lock.release();
    }

    @Override
    protected void handleOnDestroy() {
        stopDiscovery();
    }
}
