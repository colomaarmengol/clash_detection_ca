/*
 * dom.js
 *
 * Small helpers of the panel interface.
 *
 * @author Coloma+Armengol
 */

function el(tag, className, parent)
{
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (parent) parent.appendChild(element);
  return element;
}

/* ISO date (yyyy-mm-dd...) as dd/mm/yyyy */
function formatDate(iso)
{
  if (!iso) return "";
  const [y, m, d] = String(iso).substring(0, 10).split("-");
  return d && m && y ? `${d}/${m}/${y}` : String(iso);
}

/* the code at the start of a set name ("20.20.10.10 Pilars") */
function codeOf(name)
{
  const match = /^\d{2}(\.\d{2,3})*/.exec(String(name || ""));
  return match ? match[0] : "";
}

export { el, formatDate, codeOf };
