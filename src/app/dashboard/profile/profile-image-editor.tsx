"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePopup } from "@/components/popup-provider";
import { saveProfileImagePreview, useProfileImagePreview } from "@/lib/profile-image-preview";

type Point = {
  x: number;
  y: number;
};

type Props = {
  initialImage: string | null;
  fallbackText: string;
  userId?: string;
};

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_SIZE = 8 * 1024 * 1024;
const STAGE = 280;
const OUTPUT = 512;

export default function ProfileImageEditor({
  initialImage,
  fallbackText,
  userId,
}: Props) {
  const { success: showSuccess, error: showPopupError, warning: showWarning } = usePopup();
  const inputRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const pointers = useRef(new Map<number, Point>());
  const drag = useRef<{
    x: number;
    y: number;
    ox: number;
    oy: number;
  } | null>(null);
  const pinch = useRef<{
    distance: number;
    zoom: number;
    ox: number;
    oy: number;
  } | null>(null);

  const previewImage = useProfileImagePreview(userId);
  const avatar = previewImage ?? initialImage;
  const [source, setSource] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [dimensions, setDimensions] = useState({
    width: 0,
    height: 0,
  });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<Point>({
    x: 0,
    y: 0,
  });
  const [stageSize] = useState(STAGE);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const localOnly = Boolean(previewImage);

  const scaleBase =
    dimensions.width && dimensions.height
      ? Math.max(
          stageSize / dimensions.width,
          stageSize / dimensions.height,
        )
      : 1;

  const scale = scaleBase * zoom;
  const drawWidth = dimensions.width * scale;
  const drawHeight = dimensions.height * scale;

  const clamp = useCallback(
    (position: Point, nextZoom = zoom) => {
      const width = dimensions.width * scaleBase * nextZoom;
      const height = dimensions.height * scaleBase * nextZoom;
      const maxX = Math.max(0, (width - stageSize) / 2);
      const maxY = Math.max(0, (height - stageSize) / 2);

      return {
        x: Math.max(-maxX, Math.min(maxX, position.x)),
        y: Math.max(-maxY, Math.min(maxY, position.y)),
      };
    },
    [
      dimensions.height,
      dimensions.width,
      scaleBase,
      stageSize,
      zoom,
    ],
  );

  const reset = () => {
    setZoom(1);
    setOffset({
      x: 0,
      y: 0,
    });
  };

  const close = () => {
    setOpen(false);
    setSource(null);
    setError("");
    pointers.current.clear();
    drag.current = null;
    pinch.current = null;

    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
    }

    urlRef.current = null;
  };

  useEffect(() => {
    return () => {
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const chooseFile = (file?: File) => {
    if (!file) return;

    setError("");

    if (!TYPES.includes(file.type)) {
      setError("รองรับเฉพาะไฟล์ JPG, PNG และ WebP");
      return;
    }

    if (file.size > MAX_SIZE) {
      setError("ไฟล์มีขนาดใหญ่เกิน 8 MB");
      return;
    }

    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
    }

    const url = URL.createObjectURL(file);
    urlRef.current = url;

    const image = new Image();

    image.onload = () => {
      imageRef.current = image;
      setDimensions({
        width: image.naturalWidth,
        height: image.naturalHeight,
      });
      setSource(url);
      setFileName(file.name);
      reset();
      setOpen(true);
    };

    image.onerror = () => {
      URL.revokeObjectURL(url);
      urlRef.current = null;
      setError("ไม่สามารถอ่านรูปภาพนี้ได้");
    };

    image.src = url;
  };

  const changeZoom = (value: number) => {
    const nextZoom = Math.max(1, Math.min(3, value));

    setZoom(nextZoom);
    setOffset((position) => clamp(position, nextZoom));
  };

  const getPointerPosition = (
    event: React.PointerEvent<HTMLDivElement>,
  ): Point => {
    const rect = event.currentTarget.getBoundingClientRect();

    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  };

  const onPointerDown = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(
      event.pointerId,
      getPointerPosition(event),
    );

    if (pointers.current.size === 1) {
      drag.current = {
        x: event.clientX,
        y: event.clientY,
        ox: offset.x,
        oy: offset.y,
      };
    }

    if (pointers.current.size === 2) {
      const [first, second] = Array.from(
        pointers.current.values(),
      );

      pinch.current = {
        distance: Math.hypot(
          second.x - first.x,
          second.y - first.y,
        ),
        zoom,
        ox: offset.x,
        oy: offset.y,
      };

      drag.current = null;
    }
  };

  const onPointerMove = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (!pointers.current.has(event.pointerId)) return;

    pointers.current.set(
      event.pointerId,
      getPointerPosition(event),
    );

    if (pointers.current.size === 2 && pinch.current) {
      const [first, second] = Array.from(
        pointers.current.values(),
      );

      const distance = Math.hypot(
        second.x - first.x,
        second.y - first.y,
      );

      const nextZoom = Math.max(
        1,
        Math.min(
          3,
          (pinch.current.zoom * distance) /
            Math.max(1, pinch.current.distance),
        ),
      );

      setZoom(nextZoom);
      setOffset(
        clamp(
          {
            x: pinch.current.ox,
            y: pinch.current.oy,
          },
          nextZoom,
        ),
      );
    } else if (drag.current) {
      setOffset(
        clamp({
          x:
            drag.current.ox +
            event.clientX -
            drag.current.x,
          y:
            drag.current.oy +
            event.clientY -
            drag.current.y,
        }),
      );
    }
  };

  const onPointerUp = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    pointers.current.delete(event.pointerId);
    pinch.current = null;

    if (pointers.current.size === 1) {
      drag.current = {
        x: event.clientX,
        y: event.clientY,
        ox: offset.x,
        oy: offset.y,
      };
    } else {
      drag.current = null;
    }
  };

  const applyCrop = () => {
    const image = imageRef.current;

    if (!image) return;

    if (!userId) {
      showWarning("ไม่พบรหัสบัญชี จึงยังไม่สามารถบันทึกรูปทดสอบได้");
      return;
    }

    try {
      const canvas = document.createElement("canvas");
      canvas.width = OUTPUT;
      canvas.height = OUTPUT;

      const context = canvas.getContext("2d");

      if (!context) {
        throw new Error("ไม่สามารถประมวลผลรูปภาพได้");
      }

      const sourceX =
        (-offset.x + (drawWidth - stageSize) / 2) / scale;
      const sourceY =
        (-offset.y + (drawHeight - stageSize) / 2) / scale;
      const sourceWidth = stageSize / scale;
      const sourceHeight = stageSize / scale;

      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";

      context.drawImage(
        image,
        sourceX,
        sourceY,
        sourceWidth,
        sourceHeight,
        0,
        0,
        OUTPUT,
        OUTPUT,
      );

      const croppedImage = canvas.toDataURL("image/webp", 0.9);

      saveProfileImagePreview(userId, croppedImage);
      close();
      showSuccess("บันทึกรูปโปรไฟล์ทดสอบในเบราว์เซอร์แล้ว");
    } catch {
      setError("ไม่สามารถบันทึกรูปได้ กรุณาลองเลือกรูปที่มีขนาดเล็กลง");
      showPopupError("ไม่สามารถบันทึกรูปทดสอบใน Browser Storage ได้");
    }
  };

  return (
    <>
      <div className="vq-profile-avatar-tools">
        <div className="vq-profile-avatar">
          {avatar ? (
            <img src={avatar} alt="รูปโปรไฟล์" />
          ) : (
            <span>{fallbackText}</span>
          )}
        </div>

        <button
          className="vq-profile-image-edit"
          type="button"
          onClick={() => inputRef.current?.click()}
        >
          {avatar ? "เปลี่ยนรูป" : "เลือกรูปโปรไฟล์"}
        </button>

        <input
          ref={inputRef}
          className="vq-profile-file-input"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(event) => {
            chooseFile(event.target.files?.[0]);
            event.currentTarget.value = "";
          }}
        />

        {error && !open ? (
          <p className="vq-profile-image-error" role="alert">
            {error}
          </p>
        ) : null}

        {localOnly ? (
          <span className="vq-profile-image-local-note">
            บันทึกทดสอบไว้ในเบราว์เซอร์แล้ว
          </span>
        ) : null}
      </div>

      {open && source ? (
        <div
          className="vq-profile-editor-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              close();
            }
          }}
        >
          <section
            className="vq-profile-editor"
            role="dialog"
            aria-modal="true"
            aria-labelledby="vq-profile-editor-title"
          >
            <header className="vq-profile-editor-header">
              <div>
                <p className="vq-profile-section-kicker">
                  PROFILE IMAGE
                </p>
                <h2 id="vq-profile-editor-title">
                  ปรับแต่งรูปโปรไฟล์
                </h2>
                <p>
                  ลากรูปเพื่อจัดตำแหน่ง และซูมให้ได้มุมที่ต้องการ
                </p>
              </div>

              <button
                className="vq-profile-editor-close"
                type="button"
                onClick={close}
                aria-label="ปิดหน้าต่าง"
              >
                ×
              </button>
            </header>

            <div className="vq-profile-editor-body">
              <div className="vq-profile-editor-stage-column">
                <div
                  className="vq-profile-editor-stage"
                  style={{
                    width: stageSize,
                    height: stageSize,
                  }}
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerCancel={onPointerUp}
                  onWheel={(event) => {
                    event.preventDefault();
                    changeZoom(
                      zoom + (event.deltaY < 0 ? 0.08 : -0.08),
                    );
                  }}
                  role="application"
                  aria-label="ลากรูปเพื่อจัดตำแหน่ง ใช้สองนิ้วเพื่อซูม"
                >
                  <img
                    src={source}
                    alt="ตัวอย่างรูปที่กำลังปรับแต่ง"
                    draggable={false}
                    style={{
                      width: drawWidth,
                      height: drawHeight,
                      transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                    }}
                  />
                  <span className="vq-profile-editor-guide" />
                </div>

                <p className="vq-profile-editor-hint">
                  ลากเพื่อเลื่อนรูป · ใช้ล้อเมาส์หรือสองนิ้วเพื่อซูม
                </p>
              </div>

              <div className="vq-profile-editor-controls">
                <div className="vq-profile-editor-control-heading">
                  <label htmlFor="vq-profile-zoom">
                    ระดับการซูม
                  </label>
                  <strong>{zoom.toFixed(2)}×</strong>
                </div>

                <input
                  id="vq-profile-zoom"
                  className="vq-profile-zoom-slider"
                  type="range"
                  min="1"
                  max="3"
                  step="0.01"
                  value={zoom}
                  onChange={(event) =>
                    changeZoom(Number(event.target.value))
                  }
                />

                <div className="vq-profile-editor-range-labels">
                  <span>พอดีกรอบ</span>
                  <span>ขยายสูงสุด 3×</span>
                </div>

                <div className="vq-profile-editor-file">
                  <span>ไฟล์ที่เลือก</span>
                  <strong>{fileName}</strong>
                  <small>
                    {dimensions.width} × {dimensions.height} px
                  </small>
                </div>

                <div className="vq-profile-editor-actions">
                  <button
                    className="vq-profile-editor-reset"
                    type="button"
                    onClick={reset}
                  >
                    รีเซ็ตตำแหน่ง
                  </button>

                  <div>
                    <button
                      className="vq-profile-editor-cancel"
                      type="button"
                      onClick={close}
                    >
                      ยกเลิก
                    </button>
                    <button
                      className="vq-profile-editor-apply"
                      type="button"
                      onClick={applyCrop}
                    >
                      ใช้รูปตัวอย่าง
                    </button>
                  </div>
                </div>

                <p className="vq-profile-editor-disclaimer">
                  รูปนี้จะแสดงเป็นตัวอย่างในหน้านี้เท่านั้น
                  ยังไม่ถูกอัปโหลดหรือบันทึกลงบัญชี
                </p>
              </div>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
