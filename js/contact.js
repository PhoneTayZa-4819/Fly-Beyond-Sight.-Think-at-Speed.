/* VORTEX X1: demo request form (front end only, no data leaves the page) */
(function () {
  'use strict';

  var VX = (window.VX = window.VX || {});
  var form = document.getElementById('demo-form');
  if (!form) return;

  // Earliest selectable date is today, in the visitor's own time zone
  var dateInput = form.querySelector('#f-date');
  if (dateInput) {
    var d = new Date();
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    dateInput.min = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  var RULES = {
    name: function (v) { return v.trim().length >= 2 || 'Enter your name.'; },
    email: function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) || 'Enter an email address, like name@kbu.ac.th.'; },
    mission: function (v) { return !!v || 'Choose which demo you want to see.'; }
  };

  function check(input) {
    var rule = RULES[input.name];
    if (!rule) return true;
    var result = rule(input.value);
    var error = document.getElementById(input.id + '-error');
    if (result === true) {
      input.removeAttribute('aria-invalid');
      if (error) error.textContent = '';
      return true;
    }
    input.setAttribute('aria-invalid', 'true');
    if (error) error.textContent = result;
    return false;
  }

  var fields = Array.prototype.slice.call(form.querySelectorAll('[name]')).filter(function (f) { return RULES[f.name]; });

  fields.forEach(function (f) {
    // Once a field has shown an error, re-check it as the visitor fixes it
    var recheck = function () { if (f.getAttribute('aria-invalid') === 'true') check(f); };
    f.addEventListener('input', recheck);
    f.addEventListener('change', recheck);
    f.addEventListener('blur', recheck);
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var firstInvalid = null;
    fields.forEach(function (f) {
      if (!check(f) && !firstInvalid) firstInvalid = f;
    });
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }
    var email = form.elements.email.value.trim();
    var mission = form.elements.mission.value;
    if (VX.toast) VX.toast('Demo request received: ' + mission + '. We will reply to ' + email + '.');
    form.reset();
  });
})();
