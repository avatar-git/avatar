package com.morphaze.avatar

import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
import android.webkit.*
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.webkit.WebViewCompat
import org.json.JSONObject

/**
 * Morphaze Avatar SDK — Android Integration via WebView
 *
 * Embeds the avatar editor in an Android WebView. Receives avatar GLB URLs
 * via WebViewCompat message listener (modern, secure API).
 *
 * Usage:
 *   val intent = AvatarEditorActivity.createIntent(this, "myapp")
 *   startActivityForResult(intent, REQUEST_AVATAR)
 *
 * Result is returned via setResult() with AvatarInfo extras:
 *   data.getStringExtra("avatar_url")
 *   data.getStringExtra("avatar_id")
 *   data.getStringExtra("url_type")
 */
class AvatarEditorActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var subdomain: String = "demo"
    private var headless: Boolean = false

    companion object {
        const val EXTRA_SUBDOMAIN = "subdomain"
        const val EXTRA_HEADLESS = "headless"
        const val EXTRA_AVATAR_URL = "avatar_url"
        const val EXTRA_AVATAR_ID = "avatar_id"
        const val EXTRA_URL_TYPE = "url_type"
        const val EXTRA_OUTPUT_TIER = "output_tier"
        const val EXTRA_SIZE_BYTES = "size_bytes"
        private const val CAMERA_PERMISSION_REQUEST = 1001
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        subdomain = intent.getStringExtra(EXTRA_SUBDOMAIN) ?: "demo"
        headless = intent.getBooleanExtra(EXTRA_HEADLESS, false)

        // Request camera permission
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
            != PackageManager.PERMISSION_GRANTED
        ) {
            ActivityCompat.requestPermissions(
                this, arrayOf(Manifest.permission.CAMERA), CAMERA_PERMISSION_REQUEST
            )
        }

        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.allowFileAccess = true

            // Chrome Mobile UA for Google Sign-In compatibility
            settings.userAgentString = settings.userAgentString.replace(
                "wv", ""
            ) + " Chrome/120.0.0.0 Mobile"

            webChromeClient = object : WebChromeClient() {
                override fun onPermissionRequest(request: PermissionRequest) {
                    // Auto-grant camera/microphone for avatar capture
                    request.grant(request.resources)
                }
            }

            webViewClient = object : WebViewClient() {
                override fun onPageFinished(view: WebView, url: String) {
                    // Inject Firebase redirect workaround (popup auth doesn't work in WebViews)
                    view.evaluateJavascript(
                        "window.avaturnFirebaseUseSignInWithRedirect = true;", null
                    )
                }
            }
        }

        setContentView(webView)

        // Set up message listener (modern WebViewCompat API)
        setupMessageListener()

        // Load the editor
        var url = "https://$subdomain.morphaze.com/embed/avatar-editor"
        if (headless) url += "?headless=true"
        webView.loadUrl(url)
    }

    private fun setupMessageListener() {
        try {
            val origin = "https://$subdomain.morphaze.com"
            WebViewCompat.addWebMessageListener(
                webView,
                "morphaze_native",
                setOf(origin)
            ) { _, message, _, _, _ ->
                handleMessage(message.data ?: return@addWebMessageListener)
            }
        } catch (e: Exception) {
            // Fallback: inject JavaScript interface for older WebView versions
            webView.addJavascriptInterface(object {
                @JavascriptInterface
                fun receiveMessage(json: String) {
                    runOnUiThread { handleMessage(json) }
                }
            }, "MorphazeNative")

            // Inject postMessage listener that forwards to the interface
            webView.webViewClient = object : WebViewClient() {
                override fun onPageFinished(view: WebView, url: String) {
                    view.evaluateJavascript(
                        """
                        window.addEventListener('message', function(e) {
                            if (e.data && e.data.source === 'morphaze-avatar-sdk') {
                                MorphazeNative.receiveMessage(JSON.stringify(e.data));
                            }
                        });
                        window.avaturnFirebaseUseSignInWithRedirect = true;
                        """.trimIndent(), null
                    )
                }
            }
        }
    }

    private fun handleMessage(jsonString: String) {
        try {
            val json = JSONObject(jsonString)
            val source = json.optString("source")
            if (source != "morphaze-avatar-sdk") return

            val eventName = json.optString("eventName")
            if (eventName == "avatar.exported") {
                val data = json.getJSONObject("data")
                val resultIntent = intent.apply {
                    putExtra(EXTRA_AVATAR_URL, data.optString("url"))
                    putExtra(EXTRA_AVATAR_ID, data.optString("avatarId"))
                    putExtra(EXTRA_URL_TYPE, data.optString("urlType", "httpURL"))
                    putExtra(EXTRA_OUTPUT_TIER, data.optString("outputTier"))
                    putExtra(EXTRA_SIZE_BYTES, data.optLong("sizeBytes", 0))
                }
                setResult(RESULT_OK, resultIntent)
                finish()
            }
        } catch (e: Exception) {
            android.util.Log.e("AvatarSDK", "Failed to parse message: ${e.message}")
        }
    }

    /** Programmatically trigger avatar export. */
    fun triggerExport() {
        webView.evaluateJavascript(
            "window.postMessage({source:'morphaze-avatar-sdk-parent',type:'trigger-export'},'*');",
            null
        )
    }

    override fun onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack()
        } else {
            setResult(RESULT_CANCELED)
            super.onBackPressed()
        }
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }
}
