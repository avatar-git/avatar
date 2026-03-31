using System.Collections.Generic;
using UnityEngine;

namespace Morphaze.AvatarSDK
{
    /// <summary>
    /// Builds a Unity Humanoid Avatar from a downloaded GLB model at runtime.
    /// Maps FLAME/MetaHuman bone names to Unity's HumanBodyBones.
    ///
    /// This enables Mecanim animations, IK, and Live Link compatibility
    /// on dynamically loaded avatar meshes.
    /// </summary>
    public static class HumanoidAvatarBuilder
    {
        // Bone name mapping: GLB skeleton name → Unity HumanBodyBones
        private static readonly Dictionary<string, string> BoneMap = new()
        {
            // Spine
            { "Hips", "Hips" },
            { "Spine", "Spine" },
            { "Spine1", "Chest" },
            { "Spine2", "UpperChest" },
            { "Neck", "Neck" },
            { "Head", "Head" },

            // Left arm
            { "LeftShoulder", "LeftShoulder" },
            { "LeftArm", "LeftUpperArm" },
            { "LeftForeArm", "LeftLowerArm" },
            { "LeftHand", "LeftHand" },

            // Right arm
            { "RightShoulder", "RightShoulder" },
            { "RightArm", "RightUpperArm" },
            { "RightForeArm", "RightLowerArm" },
            { "RightHand", "RightHand" },

            // Left leg
            { "LeftUpLeg", "LeftUpperLeg" },
            { "LeftLeg", "LeftLowerLeg" },
            { "LeftFoot", "LeftFoot" },
            { "LeftToeBase", "LeftToes" },

            // Right leg
            { "RightUpLeg", "RightUpperLeg" },
            { "RightLeg", "RightLowerLeg" },
            { "RightFoot", "RightFoot" },
            { "RightToeBase", "RightToes" },

            // Left fingers
            { "LeftHandThumb1", "Left Thumb Proximal" },
            { "LeftHandThumb2", "Left Thumb Intermediate" },
            { "LeftHandThumb3", "Left Thumb Distal" },
            { "LeftHandIndex1", "Left Index Proximal" },
            { "LeftHandIndex2", "Left Index Intermediate" },
            { "LeftHandIndex3", "Left Index Distal" },
            { "LeftHandMiddle1", "Left Middle Proximal" },
            { "LeftHandMiddle2", "Left Middle Intermediate" },
            { "LeftHandMiddle3", "Left Middle Distal" },
            { "LeftHandRing1", "Left Ring Proximal" },
            { "LeftHandRing2", "Left Ring Intermediate" },
            { "LeftHandRing3", "Left Ring Distal" },
            { "LeftHandPinky1", "Left Little Proximal" },
            { "LeftHandPinky2", "Left Little Intermediate" },
            { "LeftHandPinky3", "Left Little Distal" },

            // Right fingers
            { "RightHandThumb1", "Right Thumb Proximal" },
            { "RightHandThumb2", "Right Thumb Intermediate" },
            { "RightHandThumb3", "Right Thumb Distal" },
            { "RightHandIndex1", "Right Index Proximal" },
            { "RightHandIndex2", "Right Index Intermediate" },
            { "RightHandIndex3", "Right Index Distal" },
            { "RightHandMiddle1", "Right Middle Proximal" },
            { "RightHandMiddle2", "Right Middle Intermediate" },
            { "RightHandMiddle3", "Right Middle Distal" },
            { "RightHandRing1", "Right Ring Proximal" },
            { "RightHandRing2", "Right Ring Intermediate" },
            { "RightHandRing3", "Right Ring Distal" },
            { "RightHandPinky1", "Right Little Proximal" },
            { "RightHandPinky2", "Right Little Intermediate" },
            { "RightHandPinky3", "Right Little Distal" },

            // Eyes & jaw
            { "LeftEye", "LeftEye" },
            { "RightEye", "RightEye" },
            { "Jaw", "Jaw" },
        };

        /// <summary>
        /// Build a Unity Humanoid Avatar from the given root transform.
        /// Finds bones by name, maps to HumanBodyBones, and calls AvatarBuilder.BuildHumanAvatar.
        /// </summary>
        public static Avatar Build(Transform root)
        {
            var allTransforms = root.GetComponentsInChildren<Transform>();
            var bonesByName = new Dictionary<string, Transform>();
            foreach (var t in allTransforms)
            {
                bonesByName[t.name] = t;
            }

            var humanDescription = new HumanDescription();
            var humanBones = new List<HumanBone>();
            var skeletonBones = new List<SkeletonBone>();

            // Map bones
            foreach (var kvp in BoneMap)
            {
                if (bonesByName.TryGetValue(kvp.Key, out var boneTransform))
                {
                    humanBones.Add(new HumanBone
                    {
                        boneName = kvp.Key,
                        humanName = kvp.Value,
                        limit = new HumanLimit { useDefaultValues = true },
                    });
                }
            }

            // Build skeleton
            foreach (var t in allTransforms)
            {
                skeletonBones.Add(new SkeletonBone
                {
                    name = t.name,
                    position = t.localPosition,
                    rotation = t.localRotation,
                    scale = t.localScale,
                });
            }

            humanDescription.human = humanBones.ToArray();
            humanDescription.skeleton = skeletonBones.ToArray();
            humanDescription.upperArmTwist = 0.5f;
            humanDescription.lowerArmTwist = 0.5f;
            humanDescription.upperLegTwist = 0.5f;
            humanDescription.lowerLegTwist = 0.5f;
            humanDescription.armStretch = 0.05f;
            humanDescription.legStretch = 0.05f;
            humanDescription.feetSpacing = 0f;
            humanDescription.hasTranslationDoF = false;

            var avatar = AvatarBuilder.BuildHumanAvatar(root.gameObject, humanDescription);

            if (avatar.isValid && avatar.isHuman)
            {
                Debug.Log($"[AvatarSDK] Humanoid avatar built: {humanBones.Count} bones mapped");
            }
            else
            {
                Debug.LogWarning($"[AvatarSDK] Avatar built but may not be fully valid ({humanBones.Count} bones)");
            }

            return avatar;
        }
    }
}
