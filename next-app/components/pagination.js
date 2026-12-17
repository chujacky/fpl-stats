"use client";

import React from "react";

// Helper function: returns array of numbers and ellipses
export function getVisiblePages(current, total) {
    const pages = [];
    if (total <= 7) {
        for (let i = 1; i <= total; i++) pages.push(i);
        return pages;
    }

    pages.push(1); // first page

    if (current > 2) pages.push("..."); // left ellipsis

    for (let i = Math.max(2, current - 2); i <= Math.min(total - 1, current + 2); i++)
        pages.push(i);

    if (current < total - 3) pages.push("..."); // right ellipsis

    pages.push(total); // last page

    return pages;
}

// Pagination component that renders HTML/JSX
export default function Pagination({ page, totalPages, setPage }) {
    return (
        <nav className="pagination is-centered" role="navigation" aria-label="pagination">
            <button
                className="pagination-previous"
                disabled={page === 1}
                onClick={() => setPage(Math.max(page - 1, 1))}
            >
                Previous
            </button>

            <button
                className="pagination-next"
                disabled={page === totalPages}
                onClick={() => setPage(Math.min(page + 1, totalPages))}
            >
                Next
            </button>

            <ul className="pagination-list">
                {getVisiblePages(page, totalPages).map((p, idx) =>
                    p === "..." ? (
                        <li key={idx}>
                            <span className="pagination-ellipsis">&hellip;</span>
                        </li>
                    ) : (
                        <li key={idx}>
                            <button
                                className={`pagination-link ${p === page ? "is-current" : ""}`}
                                onClick={() => setPage(p)}
                            >
                                {p}
                            </button>
                        </li>
                    )
                )}
            </ul>
        </nav>
    );
}