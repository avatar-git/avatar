using System;
using UnityEngine;
using UnityEngine.Events;

namespace Morphaze.AvatarSDK
{
    /// <summary>
    /// Abstract base for platform-specific avatar editor controllers.
    /// WebGL uses an HTML iframe; Mobile uses UniWebView or native WebView.
    ///
    /// Architecture follows Avaturn's proven WebView-as-iframe pattern:
    /// 1. Embed the avatar editor (web app) in a native WebView
    /// 2. Bridge JavaScript postMessage events to Unity callbacks
    /// 3. Download the GLB via glTFast
    /// 4. Build a Unity Humanoid Avatar with bone mapping
    /// </summary>
    public abstract class AvatarEditorBase : MonoBehaviour
    {
        [Header("Configuration")]
        [Tooltip("Your Morphaze project subdomain (e.g., 'myapp' for myapp.morphaze.com)")]
        [SerializeField] protected string subdomain = "demo";

        [Tooltip("Direct API link (overrides subdomain if set)")]
        [SerializeField] protected string apiLink = "";

        [Tooltip("Disable the built-in editor UI (headless mode for custom UI)")]
        [SerializeField] protected bool headlessMode = false;

        [Header("Events")]
        [Tooltip("Fired when avatar URL + metadata is received from the editor")]
        public UnityEvent<AvatarInfo> OnAvatarReceived;

        [Tooltip("Fired when GLB has been downloaded and loaded into the scene")]
        public UnityEvent<Transform> OnAvatarLoaded;

        [Tooltip("Fired on any error during the process")]
        public UnityEvent<string> OnError;

        /// <summary>The editor URL, constructed from subdomain or direct link.</summary>
        protected string EditorUrl
        {
            get
            {
                if (!string.IsNullOrEmpty(apiLink)) return apiLink;
                var url = $"https://{subdomain}.morphaze.com/embed/avatar-editor";
                if (headlessMode) url += "?headless=true";
                return url;
            }
        }

        /// <summary>Show the avatar editor.</summary>
        public abstract void Show();

        /// <summary>Hide the avatar editor.</summary>
        public abstract void Hide();

        /// <summary>Programmatically trigger avatar export.</summary>
        public abstract void TriggerExport();

        /// <summary>
        /// Called by the JavaScript bridge when avatar data is received.
        /// Parses the JSON message and fires OnAvatarReceived.
        /// </summary>
        public void ReceiveAvatarMessage(string json)
        {
            try
            {
                var msg = JsonUtility.FromJson<SDKMessage>(json);
                if (msg.source != "morphaze-avatar-sdk") return;

                if (msg.eventName == "avatar.exported")
                {
                    var info = JsonUtility.FromJson<AvatarInfo>(msg.data);
                    OnAvatarReceived?.Invoke(info);
                }
                else if (msg.eventName == "editor.error")
                {
                    OnError?.Invoke(msg.data);
                }
            }
            catch (Exception e)
            {
                Debug.LogError($"[AvatarSDK] Failed to parse message: {e.Message}");
                OnError?.Invoke(e.Message);
            }
        }
    }
}
