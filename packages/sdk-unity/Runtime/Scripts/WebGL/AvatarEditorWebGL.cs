using System.Runtime.InteropServices;
using UnityEngine;

namespace Morphaze.AvatarSDK
{
    /// <summary>
    /// WebGL-specific avatar editor controller.
    /// Uses a JavaScript iframe bridge (WebHelper.jslib) to embed the editor.
    ///
    /// Requires a custom WebGL template that provides:
    ///   window.setupMorphazeIframe(url), window.showMorphazeIframe(), window.hideMorphazeIframe()
    ///
    /// The iframe communicates back via Unity's SendMessage to ReceiveAvatarMessage().
    /// </summary>
    public class AvatarEditorWebGL : AvatarEditorBase
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")]
        private static extern void SetupMorphazeIframeJS(string url, string gameObjectName, string unityVersion, string platform);

        [DllImport("__Internal")]
        private static extern void ShowMorphazeIframeJS();

        [DllImport("__Internal")]
        private static extern void HideMorphazeIframeJS();

        [DllImport("__Internal")]
        private static extern void TriggerExportJS();
#endif

        private void Start()
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            SetupMorphazeIframeJS(
                EditorUrl,
                gameObject.name, // SendMessage target
                Application.unityVersion,
                "webgl"
            );
#else
            Debug.LogWarning("[AvatarSDK] AvatarEditorWebGL only works in WebGL builds. Use AvatarEditorMobile for other platforms.");
#endif
        }

        public override void Show()
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            ShowMorphazeIframeJS();
#endif
        }

        public override void Hide()
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            HideMorphazeIframeJS();
#endif
        }

        public override void TriggerExport()
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            TriggerExportJS();
#endif
        }
    }
}
