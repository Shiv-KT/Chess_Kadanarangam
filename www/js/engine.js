/* Talks to the computer player. Uses a background Worker so the board never freezes;
 * if a phone refuses Workers, the same code runs on the page with shorter thinking. */
(function (root) {
  'use strict';
  var worker = null, broken = false, seq = 0, waiting = {};

  function source() {
    return 'var ChessCore=(' + ChessCore.factorySource + ')();var ChessAI=(' + ChessAI.factorySource + ')(ChessCore);' +
      'onmessage=function(e){var r;try{r={id:e.data.id,ok:ChessAI.handle(e.data)};}catch(x){r={id:e.data.id,err:String(x)};}postMessage(r);};';
  }
  function start() {
    if (worker || broken) return;
    try {
      worker = new Worker(URL.createObjectURL(new Blob([source()], { type: 'text/javascript' })));
      worker.onmessage = function (e) { settle(e.data.id, e.data.err ? null : e.data.ok, e.data.err); };
      worker.onerror = function () { giveUp(); };
    } catch (e) { worker = null; broken = true; }
  }
  function giveUp() {
    if (worker) worker.terminate();
    worker = null; broken = true;
    Object.keys(waiting).forEach(function (id) { local(waiting[id].msg); });
  }
  function settle(id, value, err) {
    var w = waiting[id];
    if (!w) return;
    clearTimeout(w.timer);
    delete waiting[id];
    w.cb(value, err);
  }
  function local(msg) {
    setTimeout(function () {
      if (!waiting[msg.id]) return;
      var v = null, err, m = {};
      for (var k in msg) m[k] = msg[k];
      m.timeMs = Math.min(msg.timeMs || 700, 700);
      try { v = ChessAI.handle(m); } catch (e) { err = String(e); }
      settle(msg.id, v, err);
    }, 40);
  }
  function ask(msg, cb) {
    start();
    msg.id = ++seq;
    waiting[msg.id] = { cb: cb, msg: msg, timer: broken ? 0 : setTimeout(giveUp, 25000) };
    if (worker) worker.postMessage(msg); else local(msg);
    return msg.id;
  }
  // Forget every open question. A busy Worker is replaced so the next answer is not late.
  function cancel() {
    var ids = Object.keys(waiting);
    if (!ids.length) return;
    ids.forEach(function (id) { clearTimeout(waiting[id].timer); });
    waiting = {};
    if (worker) { worker.terminate(); worker = null; }
  }
  root.Engine = { ask: ask, cancel: cancel, mode: function () { return broken ? 'page' : 'worker'; }, forceLocal: giveUp };
})(window);
