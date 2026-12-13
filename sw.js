/*
  Dominik Notepad service worker.
  Caches the whole app (the page has the handwriting font built in) so it
  opens with no internet. Cache-first: answer from the cache, and only go
  to the network if something isn't cached.

  To ship an update: change CACHE_VERSION, rebuild, and upload. The new
  worker downloads in the background and waits; the page shows
  "Update available - tap to refresh", and tapping it sends SKIP_WAITING.
*/
"use strict";

var CACHE_VERSION = "v2";
var CACHE_NAME = "dominik-notepad-" + CACHE_VERSION;

// Relative to the service worker's folder, so this works under /dominik-notepad/.
var APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png",
  "./icons/favicon-32.png",
  "./icons/favicon.ico"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      // cache: "reload" skips the browser's HTTP cache so we store fresh files.
      return cache.addAll(APP_SHELL.map(function (url) {
        return new Request(url, { cache: "reload" });
      }));
    })
    // No skipWaiting here: a new version waits until the user taps refresh.
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key.indexOf("dominik-notepad-") === 0 && key !== CACHE_NAME) {
          return caches.delete(key);
        }
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener("message", function (event) {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", function (event) {
  var request = event.request;
  if (request.method !== "GET") return;

  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Page loads (including the start_url "./"): serve the cached page.
  if (request.mode === "navigate") {
    event.respondWith(
      caches.open(CACHE_NAME).then(function (cache) {
        return cache.match("./index.html").then(function (cached) {
          return cached || fetch(request);
        });
      }).catch(function () {
        return fetch(request);
      })
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.match(request, { ignoreSearch: true }).then(function (cached) {
        if (cached) return cached;
        return fetch(request).then(function (response) {
          if (response && response.ok && response.type === "basic") {
            cache.put(request, response.clone());
          }
          return response;
        });
      });
    })
  );
});
