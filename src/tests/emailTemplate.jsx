import React, { useState, useRef } from "react";

const MATTER_PLACEHOLDERS = [
    { label: "Docket Number", value: "{DocketNumber}" },
    { label: "Application Number", value: "{ApplicationNumber}" },
    { label: "Client Reference", value: "{ClientReference}" },
    { label: "Matter Name", value: "{MatterName}" }
];


export default function SubjectTemplateInput({ value, onChange }) {
    const [template, setTemplate] = useState(value || "");
    const textareaRef = useRef();

    const insertPlaceholder = (placeholder) => {
        const textarea = textareaRef.current;
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;

        const updated =
            template.substring(0, start) +
            placeholder +
            template.substring(end);

        setTemplate(updated);
        onChange(updated);
    };

    return (
        <div>
            <label>Email Subject Template</label>

            <textarea
                ref={textareaRef}
                value={template}
                onChange={(e) => {
                    setTemplate(e.target.value);
                    onChange(e.target.value);
                }}
                rows={3}
                style={{ width: "100%" }}
            />

            <div style={{ marginTop: 10 }}>
                <span>Insert Field: </span>

                {MATTER_PLACEHOLDERS.map((field) => (
                    <button
                        key={field.value}
                        onClick={() => insertPlaceholder(field.value)}
                    >
                        {field.label}
                    </button>
                ))}
            </div>
        </div>
    );
}