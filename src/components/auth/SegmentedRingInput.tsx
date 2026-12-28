"use client";

import React, {
    forwardRef,
    useEffect,
    useImperativeHandle,
    useRef,
    useState,
} from "react";

export interface SegmentedRingInputHandle {
    focusFirst: () => void;
    focusAt: (index: number) => void;
}

interface SegmentedRingInputProps {
    groups: number[];
    groupPlaceholders?: string[];
    separator?: string;
    value: string;
    onChange: (value: string) => void;
    masked?: boolean;
    status?: "idle" | "error" | "success";
    shakeKey?: number;
    disabled?: boolean;
    ariaLabelPrefix?: string;
    onComplete?: () => void;
    onEnter?: () => void;
}

function splitValueByGroups(value: string, groups: number[]): string[] {
    const clean = value.replace(/\D/g, "");
    const res: string[] = [];
    let offset = 0;
    for (const size of groups) {
        res.push(clean.slice(offset, offset + size));
        offset += size;
    }
    return res;
}

export const SegmentedRingInput = forwardRef<
    SegmentedRingInputHandle,
    SegmentedRingInputProps
>(function SegmentedRingInput(
    {
        groups,
        groupPlaceholders,
        separator = "-",
        value,
        onChange,
        masked = false,
        status = "idle",
        shakeKey = 0,
        disabled = false,
        ariaLabelPrefix = "ส่วนที่",
        onComplete,
        onEnter,
    },
    ref
) {
    const totalLength = groups.reduce((sum, g) => sum + g, 0);
    const [segments, setSegments] = useState<string[]>(() =>
        splitValueByGroups(value, groups)
    );
    const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
    const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

    // Sync from external value changes (e.g., reset or prefill)
    useEffect(() => {
        if (segments.join("") !== value) {
            setSegments(splitValueByGroups(value, groups));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [value, totalLength]);

    useImperativeHandle(ref, () => ({
        focusFirst: () => {
            inputRefs.current[0]?.focus();
        },
        focusAt: (index: number) => {
            const clamped = Math.max(0, Math.min(index, groups.length - 1));
            inputRefs.current[clamped]?.focus();
        },
    }));

    const commitSegments = (next: string[], maybeComplete = false) => {
        setSegments(next);
        const joined = next.join("");
        onChange(joined);
        if (
            maybeComplete &&
            next.every((seg, idx) => seg.length === groups[idx])
        ) {
            onComplete?.();
        }
    };

    const distributeDigitsFrom = (startGroup: number, rawDigits: string) => {
        const digits = rawDigits.replace(/\D/g, "");
        if (!digits) return;

        const next = [...segments];
        const beginGroup = digits.length >= totalLength ? 0 : startGroup;
        let digitCursor = 0;
        let lastTouchedGroup = beginGroup;

        for (
            let g = beginGroup;
            g < groups.length && digitCursor < digits.length;
            g++
        ) {
            const size = groups[g];
            next[g] = digits.slice(digitCursor, digitCursor + size);
            digitCursor += size;
            lastTouchedGroup = g;
        }

        commitSegments(next, true);

        const targetGroup =
            next[lastTouchedGroup].length === groups[lastTouchedGroup] &&
            lastTouchedGroup + 1 < groups.length
                ? lastTouchedGroup + 1
                : lastTouchedGroup;

        requestAnimationFrame(() => {
            inputRefs.current[targetGroup]?.focus();
        });
    };

    const handleChange = (
        groupIdx: number,
        e: React.ChangeEvent<HTMLInputElement>
    ) => {
        const raw = e.target.value.replace(/\D/g, "");
        const maxLen = groups[groupIdx];

        if (raw.length > maxLen) {
            distributeDigitsFrom(groupIdx, raw);
            return;
        }

        const next = [...segments];
        next[groupIdx] = raw;
        commitSegments(next, true);

        if (raw.length === maxLen && groupIdx + 1 < groups.length) {
            inputRefs.current[groupIdx + 1]?.focus();
        }
    };

    const handleKeyDown = (
        groupIdx: number,
        e: React.KeyboardEvent<HTMLInputElement>
    ) => {
        if (e.key === "Backspace") {
            if (segments[groupIdx] === "" && groupIdx > 0) {
                e.preventDefault();
                const prev = segments[groupIdx - 1];
                const next = [...segments];
                next[groupIdx - 1] = prev.slice(0, -1);
                commitSegments(next);
                inputRefs.current[groupIdx - 1]?.focus();
            }
        } else if (e.key === "ArrowLeft") {
            const pos = e.currentTarget.selectionStart ?? 0;
            if (pos === 0 && groupIdx > 0) {
                e.preventDefault();
                inputRefs.current[groupIdx - 1]?.focus();
            }
        } else if (e.key === "ArrowRight") {
            const pos = e.currentTarget.selectionStart ?? 0;
            if (
                pos >= segments[groupIdx].length &&
                groupIdx + 1 < groups.length
            ) {
                e.preventDefault();
                inputRefs.current[groupIdx + 1]?.focus();
            }
        } else if (e.key === "Enter") {
            e.preventDefault();
            onEnter?.();
        }
    };

    const handlePaste = (
        groupIdx: number,
        e: React.ClipboardEvent<HTMLInputElement>
    ) => {
        e.preventDefault();
        const text = e.clipboardData.getData("text");
        distributeDigitsFrom(groupIdx, text);
    };

    const getGroupWidthClass = (size: number) => {
        if (size <= 2) return "w-[62px] sm:w-[74px]";
        if (size === 3) return "w-[76px] sm:w-[90px]";
        return "w-[96px] sm:w-[112px]";
    };

    return (
        <div
            key={shakeKey}
            className={`flex items-center justify-center gap-2 sm:gap-2.5 ${
                status === "error" ? "animate-input-shake" : ""
            }`}
        >
            {groups.map((groupSize, groupIdx) => {
                const val = segments[groupIdx] ?? "";
                const isFocused = focusedIndex === groupIdx;
                const isComplete = val.length === groupSize;

                const ringStateClass =
                    status === "success"
                        ? "bg-emerald-400/90 shadow-[0_0_16px_rgba(16,185,129,0.55)]"
                        : status === "error"
                          ? "bg-rose-500/90 shadow-[0_0_14px_rgba(244,63,94,0.45)]"
                          : isFocused
                            ? "ai-ring-active shadow-[0_0_18px_rgba(56,189,248,0.45)]"
                            : isComplete
                              ? "bg-sky-400/45"
                              : "bg-white/15 hover:bg-white/25";

                return (
                    <React.Fragment key={groupIdx}>
                        <div
                            className={`relative rounded-xl p-[1.5px] transition-all duration-200 ${ringStateClass} ${
                                isFocused ? "scale-[1.03] z-10" : ""
                            }`}
                        >
                            <input
                                ref={(el) => {
                                    inputRefs.current[groupIdx] = el;
                                }}
                                type="text"
                                inputMode="numeric"
                                pattern="[0-9]*"
                                autoComplete="one-time-code"
                                name={`${ariaLabelPrefix}-${groupIdx}`}
                                data-lpignore="true"
                                data-1p-ignore="true"
                                data-form-type="other"
                                disabled={disabled}
                                value={val}
                                placeholder={groupPlaceholders?.[groupIdx] ?? ""}
                                aria-label={`${ariaLabelPrefix} ${groupIdx + 1}`}
                                onChange={(e) => handleChange(groupIdx, e)}
                                onKeyDown={(e) => handleKeyDown(groupIdx, e)}
                                onPaste={(e) => handlePaste(groupIdx, e)}
                                onFocus={() => setFocusedIndex(groupIdx)}
                                onBlur={() =>
                                    setFocusedIndex((prev) =>
                                        prev === groupIdx ? null : prev
                                    )
                                }
                                className={`${getGroupWidthClass(
                                    groupSize
                                )} h-11 sm:h-12 rounded-[10.5px] bg-[#071B3A]/95 text-center text-base sm:text-lg font-bold tracking-[0.22em] ${
                                    masked && val !== ""
                                        ? "text-transparent"
                                        : "text-white"
                                } placeholder-blue-200/40 focus:outline-none focus:bg-[#0B254D] transition-colors caret-sky-300 selection:bg-sky-500/40`}
                            />
                            {masked && val !== "" && (
                                <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-0 flex items-center justify-center text-white text-lg sm:text-xl font-bold tracking-[0.22em] select-none"
                                >
                                    {"•".repeat(val.length)}
                                </span>
                            )}
                        </div>
                        {groupIdx < groups.length - 1 && (
                            <span
                                className="text-blue-200/55 font-bold text-base sm:text-lg select-none"
                                aria-hidden="true"
                            >
                                {separator}
                            </span>
                        )}
                    </React.Fragment>
                );
            })}
        </div>
    );
});
