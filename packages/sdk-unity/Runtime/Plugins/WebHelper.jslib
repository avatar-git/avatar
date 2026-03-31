// Morphaze Avatar SDK — WebGL JavaScript Bridge
// Communicates between the Unity WebGL canvas and the avatar editor iframe.

mergeInto(LibraryManager.library, {

  SetupMorphazeIframeJS: function(urlPtr, gameObjectNamePtr, unityVersionPtr, platformPtr) {
    var url = UTF8ToString(urlPtr);
    var gameObjectName = UTF8ToString(gameObjectNamePtr);
    var unityVersion = UTF8ToString(unityVersionPtr);
    var platform = UTF8ToString(platformPtr);

    // Store for later use
    window.__morphazeConfig = { url: url, gameObjectName: gameObjectName };

    // Listen for postMessage from the iframe
    window.addEventListener('message', function(event) {
      var data = event.data;
      if (!data || data.source !== 'morphaze-avatar-sdk') return;

      // Forward to Unity via SendMessage
      var json = JSON.stringify(data);
      SendMessage(gameObjectName, 'ReceiveAvatarMessage', json);
    });
  },

  ShowMorphazeIframeJS: function() {
    if (window.showMorphazeIframe) {
      window.showMorphazeIframe();
    } else if (window.__morphazeConfig) {
      // Create iframe if the template didn't provide showMorphazeIframe
      var existing = document.getElementById('morphaze-avatar-iframe');
      if (existing) {
        existing.style.display = 'block';
        return;
      }

      var iframe = document.createElement('iframe');
      iframe.id = 'morphaze-avatar-iframe';
      iframe.src = window.__morphazeConfig.url;
      iframe.allow = 'camera; microphone; clipboard-write';
      iframe.allowFullscreen = true;
      iframe.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;border:none;z-index:9999;';
      document.body.appendChild(iframe);
    }
  },

  HideMorphazeIframeJS: function() {
    if (window.hideMorphazeIframe) {
      window.hideMorphazeIframe();
    } else {
      var iframe = document.getElementById('morphaze-avatar-iframe');
      if (iframe) iframe.style.display = 'none';
    }
  },

  TriggerExportJS: function() {
    var iframe = document.getElementById('morphaze-avatar-iframe');
    if (iframe && iframe.contentWindow) {
      iframe.contentWindow.postMessage(
        { source: 'morphaze-avatar-sdk-parent', type: 'trigger-export' },
        '*'
      );
    }
  }
});
