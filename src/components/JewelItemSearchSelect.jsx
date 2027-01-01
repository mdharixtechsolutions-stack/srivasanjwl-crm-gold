import React, { useState, useRef, useEffect, useLayoutEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, X } from 'lucide-react';
import { getTransliterationSuggestionsSync } from '../utils/indicTransliteration.js';

const TAMIL_CONSONANTS = {
  'க': 'k',
  'ங': 'ng',
  'ச': 's',
  'ஜ': 'j',
  'ஞ': 'nj',
  'ட': 't',
  'ண': 'n',
  'த': 'th',
  'ந': 'n',
  'ன': 'n',
  'ப': 'p',
  'ம': 'm',
  'ய': 'y',
  'ர': 'r',
  'ற': 'r',
  'ல': 'l',
  'ள': 'l',
  'ழ': 'zh',
  'வ': 'v',
  'ஷ': 'sh',
  'ஸ': 's',
  'ஹ': 'h'
};

const TAMIL_VOWELS = {
  'அ': 'a',
  'ஆ': 'aa',
  'இ': 'i',
  'ஈ': 'ee',
  'உ': 'u',
  'ஊ': 'oo',
  'எ': 'e',
  'ஏ': 'e',
  'ஐ': 'ai',
  'ஒ': 'o',
  'ஓ': 'o',
  'ஔ': 'au'
};

const TAMIL_VOWEL_SIGNS = {
  'ா': 'aa',
  'ி': 'i',
  'ீ': 'ee',
  'ு': 'u',
  'ூ': 'oo',
  'ெ': 'e',
  'ே': 'e',
  'ை': 'ai',
  'ொ': 'o',
  'ோ': 'o',
  'ௌ': 'au',
  '்': ''
};

// Common Tanglish / English aliases for Tamil jewellery names (handles loanwords & spelling variants)
const TAMIL_KEYWORD_ALIASES = [
  ['தோடு', 'thodu todu thothu ear stud'],
  ['தொங்கல்', 'thongal tongal hanging drop'],
  ['ஜிமிக்கி', 'jimikki jimiki jhimki jhumka'],
  ['வளையல்', 'valaiyal valayal bangle'],
  ['மோதிரம்', 'mothiram modhiram motiram ring'],
  ['ஆரம்', 'aaram aram haram haaram'],
  ['நெக்லஸ்', 'necklace neklas neckles'],
  ['செயின்', 'chain seyin sangili'],
  ['மாட்டால்', 'mattal maattal matal'],
  ['கை பட்டி', 'kai patti hand bracelet'],
  ['நெத்தி சுட்டி', 'nethi sutti chutti maang tikka'],
  ['சோக்கர்', 'choker sokkar chokar'],
  ['டாலர்', 'dollar locket pendant'],
  ['பேபி', 'baby kid'],
  ['சாதா', 'saatha sadha plain'],
  ['நெளி', 'neli'],
  ['வெள்ளி', 'velli silver'],
  ['கொலுசு', 'kolusu anklet'],
  ['காப்பு', 'kappu kaappu kada'],
  ['அருணா', 'aruna arunakodi waist'],
  ['கடா', 'kada kadda'],
  ['காசு', 'kasu kaasu coin'],
  ['ஸ்டார்', 'star'],
  ['தாயத்து', 'thayathu tayathu thavathu'],
  ['பொட்டு', 'pottu botu'],
  ['மணி', 'mani beads'],
  ['கம்பி', 'kambi wire'],
  ['நாணல்', 'naanal nanal'],
  ['குழாய்', 'kuzhai kulai'],
  ['கரிச', 'karisa'],
  ['தலை', 'thalai head'],
  ['சிட்டி', 'sitti chitti'],
  ['தோல்', 'thol'],
  ['செட்டு', 'set settu'],
  ['கல்', 'kal stone'],
  ['பேசரி', 'pesari besari'],
  ['குமிழ்', 'kumizh kumil'],
  ['மூக்குத்தி', 'mookkuthi mukkuthi mukuthi nose pin'],
  ['கோஸ்', 'kos gose'],
  ['கை', 'kai hand'],
  ['காது', 'kaathu kathu ear']
];

function romanizeTamil(text = '') {
  const chars = Array.from(String(text || ''));
  let out = '';
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    const next = chars[i + 1];
    if (TAMIL_CONSONANTS[ch]) {
      const base = TAMIL_CONSONANTS[ch];
      if (next && Object.prototype.hasOwnProperty.call(TAMIL_VOWEL_SIGNS, next)) {
        out += base + TAMIL_VOWEL_SIGNS[next];
        i += 1;
      } else {
        out += base + 'a';
      }
    } else if (TAMIL_VOWELS[ch]) {
      out += TAMIL_VOWELS[ch];
    } else if (Object.prototype.hasOwnProperty.call(TAMIL_VOWEL_SIGNS, ch)) {
      out += TAMIL_VOWEL_SIGNS[ch];
    } else {
      out += ch.toLowerCase();
    }
  }
  return out;
}

function normalizePhonetic(text = '') {
  return String(text || '')
    .toLowerCase()
    .replace(/aa/g, 'a')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/th/g, 't')
    .replace(/dh/g, 'd')
    .replace(/d/g, 't')
    .replace(/zh/g, 'l')
    .replace(/sh/g, 's')
    .replace(/ch/g, 's')
    .replace(/kh/g, 'k')
    .replace(/ph/g, 'p')
    .replace(/kk/g, 'k')
    .replace(/tt/g, 't')
    .replace(/pp/g, 'p')
    .replace(/mm/g, 'm')
    .replace(/ll/g, 'l')
    .replace(/nn/g, 'n')
    .replace(/ss/g, 's')
    .replace(/ai/g, 'a')
    .replace(/[^a-z0-9]/g, '');
}

function buildSearchIndex(item) {
  const name = String(item?.item_name || '');
  const purity = String(item?.standard_purity || '');
  const category = String(item?.category || '');
  const rawCombined = `${name} ${purity} ${category}`.toLowerCase();
  const roman = romanizeTamil(name);
  const aliasParts = [];
  for (const [taWord, aliases] of TAMIL_KEYWORD_ALIASES) {
    if (name.includes(taWord)) aliasParts.push(aliases);
  }
  const aliasStr = aliasParts.join(' ').toLowerCase();
  const phoneticParts = `${roman} ${aliasStr}`.split(/\s+/).filter(Boolean).map(normalizePhonetic);
  return {
    rawCombined,
    roman,
    aliasStr,
    phoneticJoined: normalizePhonetic(`${roman} ${aliasStr} ${name}`),
    phoneticParts
  };
}

function getDisplayLabel(item) {
  if (!item) return '';
  return `${item.item_name} [${item.standard_purity}]`;
}

export default function JewelItemSearchSelect({
  items = [],
  value,
  onChange,
  onMoveNext,
  placeholder = 'Type Tamil or English (e.g. தோடு / thodu)...',
  className = ''
}) {
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const wrapperRef = useRef(null);

  const selectedItem = useMemo(
    () => items.find((j) => Number(j.id) === Number(value)) || null,
    [items, value]
  );

  const indexedItems = useMemo(
    () =>
      items.map((item) => ({
        item,
        label: getDisplayLabel(item),
        idx: buildSearchIndex(item)
      })),
    [items]
  );

  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [coords, setCoords] = useState(null);

  const updateCoords = useCallback(() => {
    if (!inputRef.current || typeof window === 'undefined') return;
    const rect = inputRef.current.getBoundingClientRect();
    const width = Math.max(260, Math.min(420, rect.width || 280));
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpwards = spaceBelow < 240 && rect.top > 240;
    setCoords({
      top: openUpwards ? rect.top - 4 : rect.bottom + 4,
      left,
      width,
      openUpwards
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    updateCoords();
    const reposition = () => updateCoords();
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    return () => {
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
    };
  }, [isOpen, updateCoords]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(e.target) &&
        (!listRef.current || !listRef.current.contains(e.target))
      ) {
        setIsOpen(false);
        setIsTyping(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const filtered = useMemo(() => {
    const q = isTyping ? String(query || '').trim().toLowerCase() : '';
    if (!q) return indexedItems;

    const tokens = q.split(/\s+/).filter(Boolean);
    const tamilQueries = new Set();
    const isAsciiOnly = /^[a-z0-9\s]+$/i.test(q);
    if (isAsciiOnly) {
      for (const tok of tokens) {
        if (/^[a-z]+$/i.test(tok)) {
          try {
            const sug = getTransliterationSuggestionsSync(tok, 'ta');
            for (const s of sug) {
              if (s && s.toLowerCase() !== tok.toLowerCase()) {
                tamilQueries.add(s.toLowerCase());
              }
            }
          } catch {
            // Ignore transliteration errors
          }
        }
      }
    }

    const qPhonetic = normalizePhonetic(q);

    return indexedItems
      .map((entry) => {
        const { rawCombined, roman, aliasStr, phoneticJoined, phoneticParts } = entry.idx;
        let score = 0;

        // 1. Direct substring match (Tamil or English or purity)
        if (rawCombined.includes(q)) score += rawCombined.startsWith(q) ? 100 : 80;

        // 2. Every space-separated token matches raw / transliterated / roman / alias / phonetic
        const tokenMatch = tokens.every((tok) => {
          if (rawCombined.includes(tok) || roman.includes(tok) || aliasStr.includes(tok)) return true;
          const tokPhon = normalizePhonetic(tok);
          if (tokPhon && (phoneticJoined.includes(tokPhon) || phoneticParts.some((p) => p.includes(tokPhon)))) {
            return true;
          }
          if (tamilQueries.size > 0) {
            for (const ta of tamilQueries) {
              if (rawCombined.includes(ta)) return true;
            }
          }
          return false;
        });

        if (!tokenMatch && score === 0) return null;

        if (roman.includes(q) || aliasStr.includes(q)) score += 60;
        if (qPhonetic && phoneticJoined.includes(qPhonetic)) score += 40;
        for (const ta of tamilQueries) {
          if (rawCombined.includes(ta)) {
            score += rawCombined.startsWith(ta) ? 95 : 70;
          }
        }

        return { entry, score };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.entry);
  }, [indexedItems, isTyping, query]);

  useLayoutEffect(() => {
    if (!isOpen || !listRef.current) return;
    const activeEl = listRef.current.querySelector(`[data-option-idx="${activeIndex}"]`);
    if (activeEl && typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, isOpen, filtered.length]);

  const openDropdown = () => {
    setIsOpen(true);
    updateCoords();
    const selIdx = indexedItems.findIndex((e) => Number(e.item.id) === Number(value));
    setActiveIndex(selIdx >= 0 ? selIdx : 0);
  };

  const commitItem = (item, moveNextAfter = false) => {
    if (item && typeof onChange === 'function') {
      onChange(item.id);
    }
    setIsOpen(false);
    setIsTyping(false);
    setQuery('');
    if (moveNextAfter && typeof onMoveNext === 'function') {
      requestAnimationFrame(() => onMoveNext(inputRef.current));
    }
  };

  const handleFocus = () => {
    openDropdown();
    requestAnimationFrame(() => {
      try {
        inputRef.current?.select();
      } catch {
        // ignore
      }
    });
  };

  const handleInputChange = (e) => {
    const val = e.target.value;
    setQuery(val);
    setIsTyping(true);
    setIsOpen(true);
    setActiveIndex(0);
    updateCoords();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) {
        openDropdown();
        return;
      }
      if (filtered.length > 0) {
        setActiveIndex((prev) => (prev + 1) % filtered.length);
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) {
        openDropdown();
        return;
      }
      if (filtered.length > 0) {
        setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
      }
      return;
    }

    if (e.key === 'Escape') {
      if (isOpen) {
        e.preventDefault();
        setIsOpen(false);
        setIsTyping(false);
        setQuery('');
      }
      return;
    }

    if (e.key === 'Tab') {
      setIsOpen(false);
      setIsTyping(false);
      setQuery('');
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      if (isTyping && filtered.length > 0) {
        const chosen = filtered[activeIndex] || filtered[0];
        commitItem(chosen.item, true);
      } else if (isOpen && filtered.length > 0) {
        const chosen = filtered[activeIndex] || filtered.find((x) => Number(x.item.id) === Number(value)) || filtered[0];
        commitItem(chosen.item, true);
      } else {
        setIsOpen(false);
        setIsTyping(false);
        setQuery('');
        if (typeof onMoveNext === 'function') {
          onMoveNext(inputRef.current);
        }
      }
    }
  };

  const displayValue = isTyping ? query : getDisplayLabel(selectedItem);

  const dropdownPortal =
    isOpen &&
    coords &&
    typeof document !== 'undefined' &&
    createPortal(
      <div
        ref={listRef}
        style={{
          position: 'fixed',
          top: coords.top,
          left: coords.left,
          width: coords.width,
          transform: coords.openUpwards ? 'translateY(-100%)' : 'none',
          zIndex: 9999
        }}
        className="bg-white border border-amber-300 rounded-xl shadow-2xl overflow-hidden text-xs"
      >
        <div className="px-2.5 py-1.5 bg-amber-50/80 border-b border-amber-200/70 flex items-center justify-between text-[10px] font-semibold text-amber-900">
          <span>Type Tamil or English (e.g. தோடு / thodu / chain)</span>
          <span className="font-mono text-slate-500">↑↓ Enter</span>
        </div>
        <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="px-3 py-3 text-center text-slate-500 text-xs">
              No matching jewel item for &ldquo;{query}&rdquo;
            </div>
          ) : (
            filtered.map((entry, idx) => {
              const isHighlighted = idx === activeIndex;
              const isSelected = Number(entry.item.id) === Number(value);
              return (
                <button
                  key={entry.item.id}
                  type="button"
                  data-option-idx={idx}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    commitItem(entry.item, false);
                    inputRef.current?.focus();
                  }}
                  className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    isHighlighted
                      ? 'bg-amber-500 text-slate-950 font-bold'
                      : isSelected
                        ? 'bg-amber-50 text-amber-950 font-semibold'
                        : 'text-slate-800 hover:bg-amber-50/60'
                  }`}
                >
                  <span className="truncate">{entry.item.item_name}</span>
                  <span
                    className={`shrink-0 font-mono text-[10px] px-1.5 py-0.5 rounded ${
                      isHighlighted
                        ? 'bg-white/30 text-slate-950 font-bold'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {entry.item.standard_purity}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>,
      document.body
    );

  return (
    <div ref={wrapperRef} className="relative w-full">
      <input
        ref={inputRef}
        type="text"
        value={displayValue}
        onFocus={handleFocus}
        onClick={() => {
          if (!isOpen) openDropdown();
        }}
        onChange={handleInputChange}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-expanded={isOpen}
        aria-autocomplete="list"
        className={`${className} pr-10`}
      />
      <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
        {isTyping && query ? (
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={(e) => {
              e.preventDefault();
              setQuery('');
              setActiveIndex(0);
              inputRef.current?.focus();
            }}
            className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
            title="Clear search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : (
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={(e) => {
              e.preventDefault();
              if (isOpen) {
                setIsOpen(false);
                setIsTyping(false);
                setQuery('');
              } else {
                inputRef.current?.focus();
                openDropdown();
              }
            }}
            className="p-0.5 text-slate-500 hover:text-slate-800 cursor-pointer"
            title="Toggle jewel list"
          >
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>
      {dropdownPortal}
    </div>
  );
}
