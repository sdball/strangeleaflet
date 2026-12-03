// <side-by-side>: the leaflet's summary table, made readable on a phone.
// Wide enough, it stays the table it is. Narrower, each row becomes a card:
// the page it sums up as a heading, then the BEAM's cell and Node's, each
// labelled with its column's header. Without this module (feed readers,
// no JS) it's the plain table.

document.head.insertAdjacentHTML("beforeend", `<style>
  side-by-side:defined {
    display: block;
    container: side-by-side / inline-size;
    margin: 0 0 1.25em;
  }
  side-by-side:defined table {
    margin: 0;
  }
  @container side-by-side (max-width: 34rem) {
    side-by-side:defined table,
    side-by-side:defined tbody,
    side-by-side:defined tr,
    side-by-side:defined td {
      display: block;
    }
    side-by-side:defined thead {
      display: none;
    }
    side-by-side:defined tr {
      padding: .75rem 0;
      border-bottom: 1px solid var(--line);
    }
    side-by-side:defined td {
      padding: .2rem 0;
      border: 0;
    }
    side-by-side:defined td:first-child {
      font-family: var(--type);
      font-weight: 700;
    }
    side-by-side:defined td[data-label]::before {
      content: attr(data-label);
      display: block;
      font-family: var(--type);
      font-size: .8rem;
      color: var(--muted);
    }
  }
</style>`);

customElements.define("side-by-side", class extends HTMLElement {
  connectedCallback() {
    const headers = [...this.querySelectorAll("thead th")].map((th) => th.textContent.trim());
    for (const row of this.querySelectorAll("tbody tr")) {
      [...row.cells].forEach((cell, i) => {
        if (i > 0 && headers[i]) cell.dataset.label = headers[i];
      });
    }
  }
});
