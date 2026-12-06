/* VORTEX X1: accessory quick view (native <dialog>: focus trap and Esc come for free) */
(function () {
  'use strict';

  var VX = (window.VX = window.VX || {});
  var dialog = document.getElementById('quickview');
  if (!dialog || typeof dialog.showModal !== 'function') return;

  var ITEMS = {
    battery: {
      name: 'Flight Battery Plus',
      icon: 'battery-full',
      text: 'More air time for long survey days. With it fitted, X1 weighs more than 249 g.',
      specs: [['Capacity', '3,850 mAh'], ['Flight time', 'Up to 58 min'], ['Weight', '121 g'], ['Charge time', '70 min at 65 W']],
      payload: null
    },
    rtk: {
      name: 'RTK Mapping Module',
      icon: 'satellite',
      text: 'Centimetre-level positioning, so campus maps line up with survey plans.',
      specs: [['Accuracy', '1 cm + 1 ppm'], ['Weight', '32 g'], ['Mount', 'Top accessory port'], ['Power draw', '1.8 W']],
      payload: 32
    },
    spotlight: {
      name: 'Night Spotlight',
      icon: 'flashlight',
      text: 'A focused beam for night patrols, car parks and dark stairwells.',
      specs: [['Brightness', '2,400 lm'], ['Beam angle', '22°'], ['Weight', '35 g'], ['Reach', 'Lights targets to 50 m']],
      payload: 35
    },
    guard: {
      name: '360° Propeller Guard',
      icon: 'shield',
      text: 'A snap-on cage for flying indoors and close to walls or trees.',
      specs: [['Weight', '34 g'], ['Material', 'Carbon-reinforced PC'], ['Fitting', 'Tool-free, 10 s'], ['Best for', 'Indoor inspection']],
      payload: 34
    }
  };

  var titleEl = dialog.querySelector('[data-qv-title]');
  var textEl = dialog.querySelector('[data-qv-text]');
  var specsEl = dialog.querySelector('[data-qv-specs]');
  var iconEl = dialog.querySelector('[data-qv-icon]');
  var tryBtn = dialog.querySelector('[data-qv-try]');
  var current = null;

  function open(id) {
    var item = ITEMS[id];
    if (!item) return;
    current = item;

    titleEl.textContent = item.name;
    textEl.textContent = item.text;

    specsEl.textContent = '';
    item.specs.forEach(function (pair) {
      var row = document.createElement('div');
      var dt = document.createElement('dt');
      var dd = document.createElement('dd');
      dt.textContent = pair[0];
      dd.textContent = pair[1];
      row.appendChild(dt);
      row.appendChild(dd);
      specsEl.appendChild(row);
    });

    iconEl.textContent = '';
    var i = document.createElement('i');
    i.setAttribute('data-lucide', item.icon);
    iconEl.appendChild(i);
    if (VX.renderIcons) VX.renderIcons();

    if (item.payload) {
      tryBtn.hidden = false;
      tryBtn.textContent = 'Try it in the lab (' + item.payload + ' g payload)';
    } else {
      tryBtn.hidden = true;
    }

    dialog.showModal();
  }

  document.querySelectorAll('[data-quickview]').forEach(function (btn) {
    btn.addEventListener('click', function () { open(btn.dataset.quickview); });
  });

  dialog.querySelectorAll('[data-qv-close]').forEach(function (btn) {
    btn.addEventListener('click', function () { dialog.close(); });
  });

  // Clicking the dimmed backdrop closes the dialog
  dialog.addEventListener('click', function (e) {
    if (e.target === dialog) dialog.close();
  });

  tryBtn.addEventListener('click', function () {
    if (!current || !current.payload || !VX.lab) return;
    var name = current.name;
    var grams = VX.lab.setPayload(current.payload);
    dialog.close();
    var lab = document.getElementById('lab');
    if (lab) lab.scrollIntoView({ behavior: VX.prefersReducedMotion && VX.prefersReducedMotion() ? 'auto' : 'smooth' });
    if (VX.lab.focusPayload) VX.lab.focusPayload();
    if (VX.toast) VX.toast(name + ' fitted in the lab: payload is now ' + grams + ' g.');
  });
})();
