/* VORTEX X1: model comparison switcher */
(function () {
  'use strict';

  var wrap = document.querySelector('[data-compare]');
  if (!wrap) return;

  var radios = Array.prototype.slice.call(wrap.querySelectorAll('input[name="compare-with"]'));
  var diffOnly = wrap.querySelector('#diff-only');
  var status = wrap.querySelector('#compare-status');
  var rows = Array.prototype.slice.call(wrap.querySelectorAll('tbody tr'));

  function update() {
    var checked = radios.filter(function (r) { return r.checked; })[0];
    var show = checked ? checked.value : 'both';
    wrap.dataset.show = show;

    var cols = show === 'both' ? ['x1', 'mini', 'pro'] : ['x1', show];
    var hidden = 0;

    rows.forEach(function (tr) {
      var values = cols.map(function (c) {
        var cell = tr.querySelector('[data-col="' + c + '"]');
        return cell ? cell.textContent.trim() : '';
      });
      var same = values.every(function (v) { return v === values[0]; });
      tr.classList.toggle('is-same', same);
      tr.hidden = !!(diffOnly && diffOnly.checked && same);
      if (tr.hidden) hidden++;
    });

    if (status) {
      status.textContent = diffOnly && diffOnly.checked
        ? (hidden ? hidden + (hidden === 1 ? ' matching row hidden.' : ' matching rows hidden.') : 'Every row differs.')
        : '';
    }
  }

  radios.forEach(function (r) { r.addEventListener('change', update); });
  if (diffOnly) diffOnly.addEventListener('change', update);
  update();
})();
