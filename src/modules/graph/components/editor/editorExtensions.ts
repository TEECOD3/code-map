import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { javascript } from "@codemirror/lang-javascript";
import {
  bracketMatching,
  HighlightStyle,
  indentOnInput,
  syntaxHighlighting,
  syntaxTree,
} from "@codemirror/language";
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search";
import { EditorState, RangeSetBuilder, StateEffect, StateField, type Extension } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";
import { tags } from "@lezer/highlight";

const IDENTIFIER = /[A-Za-z_$][\w$]*/g;
const NOT_CODE = /String|Comment|Template/;

export const languageFor = (file: string): Extension =>
  javascript({ jsx: /\.[cm]?[jt]sx$/.test(file), typescript: /\.[cm]?tsx?$/.test(file) });

const highlight = HighlightStyle.define([
  {
    tag: [
      tags.keyword,
      tags.modifier,
      tags.controlKeyword,
      tags.operatorKeyword,
      tags.definitionKeyword,
      tags.moduleKeyword,
    ],
    color: "var(--code-keyword)",
  },
  { tag: [tags.string, tags.special(tags.string), tags.regexp], color: "var(--code-string)" },
  { tag: [tags.number, tags.bool, tags.null, tags.atom], color: "var(--code-constant)" },
  {
    tag: [tags.comment, tags.lineComment, tags.blockComment],
    color: "var(--code-comment)",
    fontStyle: "italic",
  },
  {
    tag: [
      tags.function(tags.variableName),
      tags.function(tags.propertyName),
      tags.function(tags.definition(tags.variableName)),
    ],
    color: "var(--code-function)",
  },
  { tag: [tags.typeName, tags.className, tags.namespace], color: "var(--code-type)" },
  { tag: [tags.tagName, tags.angleBracket], color: "var(--code-tag)" },
  { tag: [tags.attributeName, tags.propertyName], color: "var(--code-property)" },
  {
    tag: [tags.definition(tags.variableName), tags.definition(tags.propertyName)],
    color: "var(--code-definition)",
  },
  { tag: [tags.operator, tags.punctuation, tags.separator, tags.bracket], color: "var(--code-punctuation)" },
  { tag: tags.invalid, color: "var(--code-invalid)" },
]);

const theme = EditorView.theme({
  "&": { height: "100%", fontSize: "12.5px", backgroundColor: "transparent", color: "var(--map-ink)" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "var(--font-mono)", lineHeight: "1.6", paddingBlock: "8px" },
  ".cm-content": { caretColor: "var(--map-ink)", paddingBlock: "0" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--map-ink)", borderLeftWidth: "2px" },
  ".cm-gutters": { backgroundColor: "var(--map-card)", border: "none", color: "var(--map-subtle)" },
  ".cm-lineNumbers .cm-gutterElement": { paddingInline: "16px 14px", minWidth: "4ch" },
  ".cm-activeLine": { backgroundColor: "var(--code-active-line)" },
  ".cm-activeLineGutter": { backgroundColor: "transparent", color: "var(--map-ink)" },
  ".cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground": {
    backgroundColor: "var(--code-selection)",
  },
  ".cm-selectionMatch": { backgroundColor: "var(--code-match)" },
  "&.cm-focused .cm-matchingBracket": {
    backgroundColor: "var(--code-match)",
    outline: "1px solid var(--map-line)",
  },
  ".cm-range-line": {
    backgroundColor: "var(--map-focus)",
    boxShadow: "inset 3px 0 0 var(--map-edge-active)",
  },
  ".cm-code-link": {
    textDecoration: "underline dotted",
    textDecorationColor: "var(--map-subtle)",
    textUnderlineOffset: "3px",
  },
  "&.cm-mod-held .cm-code-link": {
    cursor: "pointer",
    textDecorationStyle: "solid",
    textDecorationColor: "currentColor",
  },
  ".cm-panels": {
    backgroundColor: "var(--map-card-head)",
    color: "var(--map-ink)",
    borderColor: "var(--map-line)",
  },
  ".cm-panels.cm-panels-top": { borderBottom: "1px solid var(--map-line)" },
  ".cm-panel.cm-search": { fontFamily: "var(--font-body)", fontSize: "12px" },
  ".cm-textfield": {
    borderRadius: "6px",
    border: "1px solid var(--map-line)",
    backgroundColor: "var(--map-card)",
    color: "var(--map-ink)",
  },
  ".cm-button": {
    borderRadius: "6px",
    border: "1px solid var(--map-line)",
    backgroundImage: "none",
    backgroundColor: "var(--map-card)",
    color: "var(--map-ink)",
  },
  ".cm-searchMatch": { backgroundColor: "var(--code-match)" },
  ".cm-searchMatch-selected": { backgroundColor: "var(--code-selection)" },
});

export const setRange = StateEffect.define<{ start: number; end: number } | null>();

const rangeLines = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update: (value, transaction) => {
    let next = value.map(transaction.changes);
    for (const effect of transaction.effects) {
      if (!effect.is(setRange)) continue;
      if (!effect.value) {
        next = Decoration.none;
        continue;
      }
      const builder = new RangeSetBuilder<Decoration>();
      const { doc } = transaction.state;
      const last = Math.min(effect.value.end, doc.lines);
      for (let number = Math.max(1, effect.value.start); number <= last; number += 1)
        builder.add(
          doc.line(number).from,
          doc.line(number).from,
          Decoration.line({ class: "cm-range-line" }),
        );
      next = builder.finish();
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

export interface LinkOptions {
  targets: ReadonlyMap<string, string>;
  currentId?: string;
  onPick: (id: string) => void;
}

const LINK_TITLE = /Mac|iPhone|iPad/.test(typeof navigator === "undefined" ? "" : navigator.platform)
  ? "⌘-click to go to its definition"
  : "Ctrl-click to go to its definition";

const targetAt = (view: EditorView, position: number, options: LinkOptions): string | undefined => {
  const word = view.state.wordAt(position);
  if (!word) return undefined;
  if (NOT_CODE.test(syntaxTree(view.state).resolveInner(word.from, 1).name)) return undefined;
  const target = options.targets.get(view.state.sliceDoc(word.from, word.to));
  return target && target !== options.currentId ? target : undefined;
};

export const codeLinks = (options: LinkOptions): Extension => {
  const mark = Decoration.mark({ class: "cm-code-link", attributes: { title: LINK_TITLE } });
  const build = (view: EditorView): DecorationSet => {
    const builder = new RangeSetBuilder<Decoration>();
    if (!options.targets.size) return builder.finish();
    const tree = syntaxTree(view.state);
    for (const { from, to } of view.visibleRanges) {
      const text = view.state.sliceDoc(from, to);
      for (const match of text.matchAll(IDENTIFIER)) {
        const start = from + (match.index ?? 0);
        const target = options.targets.get(match[0]);
        if (!target || target === options.currentId) continue;
        if (NOT_CODE.test(tree.resolveInner(start, 1).name)) continue;
        builder.add(start, start + match[0].length, mark);
      }
    }
    return builder.finish();
  };

  const plugin = ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = build(view);
      }
      update(update: ViewUpdate) {
        if (
          update.docChanged ||
          update.viewportChanged ||
          syntaxTree(update.startState) !== syntaxTree(update.state)
        )
          this.decorations = build(update.view);
      }
    },
    { decorations: (instance) => instance.decorations },
  );

  const setHeld = (view: EditorView, held: boolean) => view.dom.classList.toggle("cm-mod-held", held);

  return [
    plugin,
    EditorView.domEventHandlers({
      mousedown: (event, view) => {
        if (!(event.metaKey || event.ctrlKey) || event.button !== 0) return false;
        const position = view.posAtCoords({ x: event.clientX, y: event.clientY });
        const target = position === null ? undefined : targetAt(view, position, options);
        if (!target) return false;
        event.preventDefault();
        options.onPick(target);
        return true;
      },
      mousemove: (event, view) => setHeld(view, event.metaKey || event.ctrlKey),
      keydown: (event, view) => setHeld(view, event.metaKey || event.ctrlKey),
      keyup: (event, view) => setHeld(view, event.metaKey || event.ctrlKey),
      mouseleave: (_event, view) => setHeld(view, false),
    }),
  ];
};

export const baseExtensions = (onSave: () => boolean): Extension[] => [
  lineNumbers(),
  highlightActiveLineGutter(),
  highlightActiveLine(),
  history(),
  drawSelection(),
  EditorState.allowMultipleSelections.of(true),
  indentOnInput(),
  bracketMatching(),
  closeBrackets(),
  highlightSelectionMatches(),
  syntaxHighlighting(highlight),
  rangeLines,
  theme,
  keymap.of([
    { key: "Mod-s", run: onSave, preventDefault: true },
    ...closeBracketsKeymap,
    ...defaultKeymap,
    ...historyKeymap,
    ...searchKeymap,
    indentWithTab,
  ]),
];
