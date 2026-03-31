using System;
using System.Threading.Tasks;
using UnityEngine;
using GLTFast;

namespace Morphaze.AvatarSDK
{
    /// <summary>
    /// Downloads and loads GLB avatar models using glTFast.
    /// Handles both HTTP URLs (from R2) and data URLs (base64).
    /// </summary>
    public class AvatarDownloader : MonoBehaviour
    {
        [Tooltip("Parent transform for the downloaded avatar")]
        [SerializeField] private Transform avatarParent;

        /// <summary>
        /// Download and instantiate a GLB avatar from an AvatarInfo.
        /// Returns the root Transform of the loaded model.
        /// </summary>
        public async Task<Transform> Download(AvatarInfo info)
        {
            if (info == null || string.IsNullOrEmpty(info.url))
            {
                Debug.LogError("[AvatarSDK] AvatarInfo has no URL");
                return null;
            }

            var parent = avatarParent != null ? avatarParent : transform;
            var go = new GameObject($"Avatar_{info.avatarId ?? "unknown"}");
            go.transform.SetParent(parent, false);

            var gltf = go.AddComponent<GltfAsset>();

            try
            {
                var success = await gltf.Load(info.url);

                if (!success)
                {
                    Debug.LogError($"[AvatarSDK] Failed to load GLB from {info.url}");
                    Destroy(go);
                    return null;
                }

                Debug.Log($"[AvatarSDK] Avatar loaded: {info.avatarId} ({info.sizeBytes / 1024}KB)");

                // Enable shadows on all renderers
                foreach (var renderer in go.GetComponentsInChildren<Renderer>())
                {
                    renderer.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.On;
                    renderer.receiveShadows = true;
                }

                return go.transform;
            }
            catch (Exception e)
            {
                Debug.LogError($"[AvatarSDK] GLB load error: {e.Message}");
                Destroy(go);
                return null;
            }
        }

        /// <summary>
        /// Replace the current avatar with a new one.
        /// Destroys the old avatar and loads the new one.
        /// </summary>
        public async Task<Transform> ReplaceAvatar(AvatarInfo info)
        {
            // Destroy existing children
            var parent = avatarParent != null ? avatarParent : transform;
            for (int i = parent.childCount - 1; i >= 0; i--)
            {
                Destroy(parent.GetChild(i).gameObject);
            }

            return await Download(info);
        }
    }
}
