/**
 * Global number-input guard & Enter-key navigation for the CRM.
 *
 * 1. Clears default/pre-filled "0" (or "-0") values to empty ("") in <input type="number">.
 * 2. Replaces "0" directly on digit entry and strips redundant leading zeros while keeping
 *    valid decimals ("0.", "0.5", "-0.5").
 * 3. Intercepts plain Enter inside form <input>/<select> fields to prevent premature submit
 *    and move focus to the next visible, focusable input or select in DOM order.
 */

const nativeValueSetter =
  typeof HTMLInputElement !== 'undefined'
    ? Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    : null;

function isGuardedNumberInput(el) {
  if (!el || el.tagName !== 'INPUT') return false;
  if (el.type !== 'number') return false;
  if (el.readOnly) return false;
  if (el.dataset && el.dataset.allowLeadingZeros === 'true') return false;
  return true;
}

export function stripLeadingZeros(raw) {
  if (typeof raw !== 'string' || raw.length === 0) return raw;
  return raw.replace(/^(-?)0+(?=\d)/, '$1');
}

function setInputValue(el, nextValue) {
  if (nativeValueSetter) {
    nativeValueSetter.call(el, nextValue);
  } else {
    el.value = nextValue;
  }
}

function isZeroValue(val) {
  return val === '0' || val === '-0';
}

function clearZeroOnElement(el) {
  if (!isGuardedNumberInput(el)) return;
  if (el.validity && el.validity.badInput) return;
  if (isZeroValue(el.value)) {
    setInputValue(el, '');
  }
}

function scanAndClearZeros(root) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  if (root.tagName === 'INPUT' && root.type === 'number') {
    if (document.activeElement !== root) clearZeroOnElement(root);
    return;
  }
  const inputs = root.querySelectorAll('input[type="number"]');
  for (let i = 0; i < inputs.length; i++) {
    const el = inputs[i];
    if (document.activeElement !== el) clearZeroOnElement(el);
  }
}

let installed = false;

export function installNumberInputGuard() {
  if (installed || typeof document === 'undefined') return;
  installed = true;

  // 0. Clear default "0" values across initial render and dynamically added modals/tabs
  const startObserver = () => {
    scanAndClearZeros(document);
    if (typeof MutationObserver === 'function') {
      const observer = new MutationObserver((mutations) => {
        for (let i = 0; i < mutations.length; i++) {
          const m = mutations[i];
          if (m.type === 'attributes') {
            if (document.activeElement !== m.target) clearZeroOnElement(m.target);
          } else if (m.addedNodes && m.addedNodes.length > 0) {
            for (let j = 0; j < m.addedNodes.length; j++) {
              const node = m.addedNodes[j];
              if (node.nodeType === 1) scanAndClearZeros(node);
            }
          }
        }
      });
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['value', 'type', 'disabled'],
      });
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startObserver, { once: true });
  } else {
    startObserver();
  }

  // 1. Clear "0" / "-0" immediately on focus
  document.addEventListener(
    'focus',
    (e) => {
      const target = e.target;
      if (!isGuardedNumberInput(target) || target.disabled) return;
      clearZeroOnElement(target);
    },
    true
  );

  // 2. Replace "0" / "-0" when typing a digit directly
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      const target = e.target;
      if (!isGuardedNumberInput(target) || target.disabled) return;
      if (!/^[0-9]$/.test(e.key)) return;

      const current = target.value;
      if (isZeroValue(current)) {
        if (target.validity && target.validity.badInput) return;
        e.preventDefault();
        const nextValue = current === '-0' ? `-${e.key}` : e.key;
        if (nextValue === current) return;
        setInputValue(target, nextValue);
        target.dispatchEvent(new Event('input', { bubbles: true }));
      }
    },
    true
  );

  // 3. Strip leading zeros on paste, mobile keyboard, or autofill
  document.addEventListener(
    'input',
    (e) => {
      const target = e.target;
      if (!isGuardedNumberInput(target) || target.disabled) return;
      const raw = target.value;
      if (!raw) return;
      const cleaned = stripLeadingZeros(raw);
      if (cleaned !== raw) setInputValue(target, cleaned);
    },
    true
  );

  // 4. Final pass on blur
  document.addEventListener(
    'blur',
    (e) => {
      const target = e.target;
      if (!isGuardedNumberInput(target) || target.disabled) return;
      const raw = target.value;
      if (!raw) return;
      const cleaned = stripLeadingZeros(raw);
      if (isZeroValue(cleaned)) {
        setInputValue(target, '');
      } else if (cleaned !== raw) {
        setInputValue(target, cleaned);
        target.dispatchEvent(new Event('input', { bubbles: true }));
      }
    },
    true
  );

  // 5. Enter key navigation inside forms (visible, focusable input/select in DOM order)
  //    Bubble phase so open IndicInput dropdowns handle Enter first.
  document.addEventListener(
    'keydown',
    (e) => {
      if (
        e.key !== 'Enter' ||
        e.defaultPrevented ||
        e.shiftKey ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.isComposing
      ) {
        return;
      }

      const target = e.target;
      if (!target || target.tagName !== 'INPUT') {
        return;
      }

      const skipTypes = ['submit', 'button', 'reset', 'checkbox', 'radio', 'file', 'hidden', 'password'];
      if (target.tagName === 'INPUT' && skipTypes.includes(String(target.type || '').toLowerCase())) {
        return;
      }
      if (target.dataset && target.dataset.enterSubmit === 'true') {
        return;
      }

      const form = target.closest('form');
      if (!form) return;

      e.preventDefault();

      const selector =
        'input:not([type="hidden"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([disabled]):not([readonly])';

      const focusableFields = Array.from(form.querySelectorAll(selector)).filter((el) => {
        if (el.tabIndex < 0) return false;
        const style = window.getComputedStyle(el);
        return (
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          el.offsetParent !== null
        );
      });

      const currentIndex = focusableFields.indexOf(target);
      if (currentIndex !== -1 && currentIndex < focusableFields.length - 1) {
        const nextField = focusableFields[currentIndex + 1];
        nextField.focus();

        if (nextField.tagName === 'INPUT' && nextField.type !== 'number') {
          try {
            nextField.select();
          } catch {
            // Ignore if input type does not support selection
          }
        }
      }
    },
    false
  );
}
