import { useEffect, useMemo, useRef, useState } from "react";
import "./App.css";

const LICENSE_KEY = import.meta.env.VITE_NUTRIENT_LICENSE_KEY;

function getViewerSdk() {
    return window.NutrientViewer;
}

function getFieldValue(field) {
    if ("value" in field) {
        return field.value ?? "";
    }

    if ("values" in field) {
        return field.values?.toJS?.() ?? [];
    }

    return "";
}

function normalizeFieldValue(value) {
    if (Array.isArray(value)) {
        return value.join(", ");
    }

    if (value && typeof value === "object" && typeof value.toJS === "function") {
        const parsed = value.toJS();
        return Array.isArray(parsed) ? parsed.join(", ") : String(parsed ?? "");
    }

    return String(value ?? "");
}

function shouldIncludeFieldValue(value) {
    const normalized = value.trim();

    if (!normalized) {
        return false;
    }

    return normalized !== "Off" && normalized !== "No";
}

function buildFieldEntries(formFields) {
    const entries = [];

    formFields.forEach(field => {
        const fieldName = field.name || field.label || field.id || "Unnamed field";
        const fieldValue = normalizeFieldValue(getFieldValue(field));

        if (!shouldIncludeFieldValue(fieldValue)) {
            return;
        }

        entries.push({
            key: String(fieldName),
            value: fieldValue,
        });
    });

    return entries;
}

export default function App() {
    const containerRef = useRef(null);
    const viewerRef = useRef(null);
    const objectUrlRef = useRef(null);

    const [activeDocument, setActiveDocument] = useState("/SB-08.pdf");
    const [documentName, setDocumentName] = useState("SB-08.pdf");
    const [isLoading, setIsLoading] = useState(false);
    const [loadError, setLoadError] = useState("");
    const [fieldEntries, setFieldEntries] = useState([]);
    const [isModalOpen, setIsModalOpen] = useState(false);

    async function refreshFieldEntries(instance = viewerRef.current) {
        if (!instance) {
            setFieldEntries([]);
            return [];
        }

        const formFields = await instance.getFormFields();
        const entries = buildFieldEntries(formFields);
        setFieldEntries(entries);
        return entries;
    }

    useEffect(() => {
        let cancelled = false;
        let instance = null;
        let handleFormFieldValueUpdate = null;

        async function loadDocument() {
            if (!containerRef.current || !activeDocument) {
                return;
            }

            setIsLoading(true);
            setLoadError("");

            try {
                const sdk = getViewerSdk();

                if (!sdk) {
                    throw new Error("Nutrient CDN failed to load. Check the script tag in index.html.");
                }

                if (viewerRef.current) {
                    await sdk.unload(containerRef.current);
                    viewerRef.current = null;
                }

                instance = await sdk.load({
                    container: containerRef.current,
                    document: activeDocument,
                    licenseKey: LICENSE_KEY || undefined,
                });

                if (cancelled) {
                    sdk.unload(containerRef.current);
                    return;
                }

                viewerRef.current = instance;
                handleFormFieldValueUpdate = changedFields => {
                    if (cancelled) {
                        return;
                    }

                    setFieldEntries(buildFieldEntries(changedFields));
                };

                instance.addEventListener("formFieldValues.update", handleFormFieldValueUpdate);
                await refreshFieldEntries(instance);
            } catch (error) {
                if (!cancelled) {
                    setLoadError(error instanceof Error ? error.message : "Failed to load PDF.");
                    setFieldEntries([]);
                }
            } finally {
                if (!cancelled) {
                    setIsLoading(false);
                }
            }
        }

        loadDocument();

        return () => {
            cancelled = true;

            if (instance && handleFormFieldValueUpdate) {
                instance.removeEventListener("formFieldValues.update", handleFormFieldValueUpdate);
            }
        };
    }, [activeDocument]);

    useEffect(() => {
        return () => {
            if (containerRef.current) {
                getViewerSdk()?.unload(containerRef.current);
            }

            if (objectUrlRef.current) {
                URL.revokeObjectURL(objectUrlRef.current);
            }
        };
    }, []);

    const fieldSummary = useMemo(() => {
        return fieldEntries.length ? `${fieldEntries.length} fields detected` : "No form fields detected";
    }, [fieldEntries]);

    function handleFileChange(event) {
        const file = event.target.files?.[0];

        if (!file) {
            return;
        }

        if (file.type !== "application/pdf") {
            setLoadError("Please upload a PDF file.");
            event.target.value = "";
            return;
        }

        if (objectUrlRef.current) {
            URL.revokeObjectURL(objectUrlRef.current);
        }

        const nextUrl = URL.createObjectURL(file);
        objectUrlRef.current = nextUrl;
        setDocumentName(file.name);
        setActiveDocument(nextUrl);
        setIsModalOpen(false);
        event.target.value = "";
    }

    async function handleOpenModal() {
        try {
            await refreshFieldEntries();
            setIsModalOpen(true);
        } catch (error) {
            setLoadError(error instanceof Error ? error.message : "Failed to read PDF form fields.");
        }
    }

    return (
        <div className="app-shell">
            <header className="topbar">
                <div>
                    <p className="eyebrow">Nutrient.io PDF Viewer</p>
                    <h1>XFA PDF Upload and Field Inspector</h1>
                    <p className="subtle">{documentName} · {fieldSummary}</p>
                </div>

                <div className="toolbar">
                    <label className="upload-button">
                        <input type="file" accept="application/pdf" onChange={handleFileChange} />
                        Upload PDF
                    </label>
                    <button
                        className="ghost-button"
                        type="button"
                        onClick={handleOpenModal}
                        disabled={!viewerRef.current}
                    >
                        View Key/Value Pairs
                    </button>
                </div>
            </header>

            {loadError ? <div className="banner error">{loadError}</div> : null}
            {!LICENSE_KEY ? (
                <div className="banner">
                    Add `VITE_NUTRIENT_LICENSE_KEY` to use your Nutrient license. The SDK may show trial behavior without it.
                </div>
            ) : null}

            <main className="viewer-panel">
                {isLoading ? <div className="loading-state">Loading PDF viewer…</div> : null}
                <div ref={containerRef} className="viewer-container" />
            </main>

            {isModalOpen ? (
                <div className="modal-backdrop" role="presentation" onClick={() => setIsModalOpen(false)}>
                    <section
                        className="modal-card"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="field-modal-title"
                        onClick={event => event.stopPropagation()}
                    >
                        <div className="modal-header">
                            <div>
                                <p className="eyebrow">Extracted Form Data</p>
                                <h2 id="field-modal-title">PDF Key/Value Pairs</h2>
                            </div>
                            <button className="close-button" type="button" onClick={() => setIsModalOpen(false)}>
                                Close
                            </button>
                        </div>

                        <div className="field-list">
                            {fieldEntries.length ? (
                                fieldEntries.map(entry => (
                                    <article style={{whiteSpace: "pre-wrap"}} className="field-row" key={entry.key}>
                                        <div className="field-key">{entry.key}</div>
                                        <div className="field-value">{entry.value || "—"}</div>
                                    </article>
                                ))
                            ) : (
                                <div className="empty-state">
                                    No form fields were detected in this PDF. If this XFA file stores data outside standard form
                                    fields, additional extraction logic may be needed.
                                </div>
                            )}
                        </div>
                    </section>
                </div>
            ) : null}
        </div>
    );
}