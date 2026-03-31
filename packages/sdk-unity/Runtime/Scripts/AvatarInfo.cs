using System;

namespace Morphaze.AvatarSDK
{
    /// <summary>
    /// Data received from the avatar editor when the user exports their avatar.
    /// Contains the GLB URL and metadata for downloading and rigging.
    /// </summary>
    [Serializable]
    public class AvatarInfo
    {
        /// <summary>GLB download URL (R2-hosted, signed, expires in 1 hour)</summary>
        public string url;

        /// <summary>"httpURL" for network download, "dataURL" for base64-encoded GLB</summary>
        public string urlType;

        /// <summary>Unique avatar identifier</summary>
        public string avatarId;

        /// <summary>FLAME shape parameters (300-dim) for re-editing</summary>
        public float[] shapeParams;

        /// <summary>FLAME expression parameters (50-dim)</summary>
        public float[] expressionParams;

        /// <summary>FLAME pose parameters (6-dim, axis-angle)</summary>
        public float[] poseParams;

        /// <summary>Output tier: preview | standard | metahuman_ready | metahuman_conformed</summary>
        public string outputTier;

        /// <summary>File size in bytes</summary>
        public long sizeBytes;

        public bool IsHttpUrl => urlType == "httpURL";
        public bool IsDataUrl => urlType == "dataURL";
    }

    /// <summary>
    /// Raw message structure from the avatar editor postMessage protocol.
    /// Matches the JavaScript: { source: "morphaze-avatar-sdk", eventName: "...", data: {...} }
    /// </summary>
    [Serializable]
    internal class SDKMessage
    {
        public string source;
        public string eventName;
        public string data; // JSON string, parsed separately based on eventName
    }
}
