// Runs before the game on the hosted site. Answers the local dev server's helper endpoints in the page.
(function () {
  var M = /*MANIFEST*/null;
  var real = window.fetch.bind(window);
  var json = function (o, s) { return Promise.resolve(new Response(JSON.stringify(o), { status: s || 200, headers: { 'content-type': 'application/json' } })); };
  window.__hogwartsHosted = true;
  window.fetch = function (input, init) {
    var u = typeof input === 'string' ? input : input && input.url;
    if (u && u.indexOf('/__') === 0) {
      var url = new URL(u, location.href);
      if (url.pathname === '/__modules') return json(M.modules);
      if (url.pathname === '/__versions') {
        var sc = url.searchParams.get('scope');
        return json(sc === null ? M.versions : { hash: M.versions.__baked.scopes[sc] || M.versions.core });
      }
      return json({ error: 'unavailable' }, 404); // screenshots fall back to a download
    }
    return real(input, init);
  };
  // Prefill the name on the letter with the signed-in player's name.
  real('/auth/me', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    if (!d || !d.user) return;
    window.__hogwartsUser = d.user;
    try { if (!localStorage.getItem('hogwarts.letter.name')) localStorage.setItem('hogwarts.letter.name', Array.from(d.user.name || d.user.username).slice(0, 28).join('')); } catch (e) {}
  }).catch(function () {});
})();
