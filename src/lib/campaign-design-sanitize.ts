import "server-only"
import sanitizeHtml from "sanitize-html"

export function sanitizeCampaignHtml(html: string) {
  return sanitizeHtml(html, {
    allowedTags: ["div", "span", "p", "br", "hr", "h1", "h2", "h3", "h4", "strong", "b", "em", "i", "u", "blockquote", "ul", "ol", "li", "a", "img", "table", "thead", "tbody", "tfoot", "tr", "td", "th", "center"],
    // Text inside these is dropped too (otherwise a <title> would show up as visible text).
    nonTextTags: ["style", "script", "textarea", "option", "title", "head", "noscript"],
    allowedAttributes: {
      "*": ["style", "width", "height", "align", "valign", "cellpadding", "cellspacing", "bgcolor", "border", "role"],
      a: ["href", "title", "target", "style"],
      img: ["src", "alt", "width", "height", "style"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesAppliedToAttributes: ["href", "src"],
    allowProtocolRelative: false,
    allowedStyles: {
      "*": {
        "color": [/^#[0-9a-f]{3,8}$/i, /^rgb\([0-9,\s]+\)$/i, /^[a-z]{3,20}$/i],
        "background-color": [/^#[0-9a-f]{3,8}$/i, /^rgb\([0-9,\s]+\)$/i, /^[a-z]{3,20}$/i],
        "font-size": [/^\d{1,3}(px|em|rem|%)$/i],
        "font-weight": [/^(normal|bold|[1-9]00)$/i],
        "font-family": [/^[a-zA-Z0-9,\s'"-]{1,100}$/],
        "line-height": [/^\d+(\.\d+)?(px|em|rem|%)?$/i],
        "text-align": [/^(left|right|center|justify)$/],
        "text-decoration": [/^(none|underline)$/],
        "margin": [/^[\d.\s%pxemrem-]{1,60}$/],
        "margin-top": [/^[\d.]+(px|em|rem|%)$/],
        "margin-bottom": [/^[\d.]+(px|em|rem|%)$/],
        "padding": [/^[\d.\s%pxemrem-]{1,60}$/],
        "padding-top": [/^[\d.]+(px|em|rem|%)$/],
        "padding-bottom": [/^[\d.]+(px|em|rem|%)$/],
        "width": [/^[\d.]+(px|%)$/],
        "max-width": [/^[\d.]+(px|%)$/],
        "height": [/^[\d.]+(px|%)$/],
        "border": [/^[\d.\s#A-Za-z-]{1,60}$/],
        "border-radius": [/^\d+(px|%)$/],
        "display": [/^(block|inline|inline-block|table)$/],
        "padding-left": [/^[\d.]+(px|em|rem|%)$/],
        "padding-right": [/^[\d.]+(px|em|rem|%)$/],
        "margin-left": [/^(auto|[\d.]+(px|em|rem|%))$/],
        "margin-right": [/^(auto|[\d.]+(px|em|rem|%))$/],
        "border-top": [/^[\d.\s#A-Za-z-]{1,60}$/],
        "border-bottom": [/^[\d.\s#A-Za-z-]{1,60}$/],
        "border-left": [/^[\d.\s#A-Za-z-]{1,60}$/],
        "border-right": [/^[\d.\s#A-Za-z-]{1,60}$/],
        "border-collapse": [/^(collapse|separate)$/],
        "vertical-align": [/^(top|middle|bottom|baseline)$/],
        "letter-spacing": [/^-?[\d.]+(px|em)$/],
        "text-transform": [/^(none|uppercase|lowercase|capitalize)$/],
        "font-style": [/^(normal|italic)$/],
        "min-width": [/^[\d.]+(px|%)$/],
      },
    },
  })
}
