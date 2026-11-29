"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePopup } from "@/components/popup-provider";
import { saveProfileCoverPreview, useProfileCoverPreview } from "@/lib/profile-image-preview";

type Point = {
  x: number;
  y: number;
};

type ProfileCoverImageEditorProps = {
  userId: string;
  initialImage?: string | null;
};

const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_FILE_SIZE = 8 * 1024 * 1024;
const STAGE_WIDTH = 420;
const STAGE_HEIGHT = 168;
const OUTPUT_WIDTH = 1600;
const OUTPUT_HEIGHT = 640;

export default function ProfileCoverImageEditor({
  userId,
  initialImage = null,
}: ProfileCoverImageEditorProps) {
  const {
    success: showSuccess,
    error: showPopupError,
    warning: showWarning,
  } = usePopup();

  const inputRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const pointersRef = useRef(new Map<number, Point>());
  const dragRef = useRef<{
    x: number;
    y: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const pinchRef = useRef<{
    distance: number;
    zoom: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  const previewCoverImage = useProfileCoverPreview(userId);
  const coverImage = previewCoverImage ?? initialImage;
  const [source, setSource] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 });
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [error, setError] = useState("");
  const isLocalOnly = Boolean(previewCoverImage);

  const scaleBase =
    dimensions.width > 0 && dimensions.height > 0
      ? Math.max(
          STAGE_WIDTH / dimensions.width,
          STAGE_HEIGHT / dimensions.height,
        )
      : 1;

  const scale = scaleBase * zoom;
  const drawWidth = dimensions.width * scale;
  const drawHeight = dimensions.height * scale;

  const clampOffset = useCallback(
    (position: Point, nextZoom = zoom) => {
      const width = dimensions.width * scaleBase * nextZoom;
      const height = dimensions.height * scaleBase * nextZoom;
      const maxX = Math.max(0, (width - STAGE_WIDTH) / 2);
      const maxY = Math.max(0, (height - STAGE_HEIGHT) / 2);

      return {
        x: Math.max(-maxX, Math.min(maxX, position.x)),
        y: Math.max(-maxY, Math.min(maxY, position.y)),
      };
    },
    [dimensions.height, dimensions.width, scaleBase, zoom],
  );

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);




  const resetCrop = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const closeEditor = useCallback(() => {
    setIsEditorOpen(false);
    setSource(null);
    setError("");
    pointersRef.current.clear();
    dragRef.current = null;
    pinchRef.current = null;

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }

    imageRef.current = null;
  }, []);

  useEffect(() => {
    if (!isEditorOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeEditor();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isEditorOpen, closeEditor]);

  const chooseFile = (file?: File) => {
    if (!file) return;

    setError("");

    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError("รองรับเฉพาะไฟล์ JPG, PNG และ WebP");
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      setError("ไฟล์มีขนาดใหญ่เกิน 8 MB");
      return;
    }

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
    }

    const objectUrl = URL.createObjectURL(file);
    objectUrlRef.current = objectUrl;

    const image = new Image();

    image.onload = () => {
      imageRef.current = image;
      setDimensions({
        width: image.naturalWidth,
        height: image.naturalHeight,
      });
      setSource(objectUrl);
      setFileName(file.name);
      resetCrop();
      setIsEditorOpen(true);
    };

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      objectUrlRef.current = null;
      setError("ไม่สามารถอ่านรูปภาพนี้ได้");
    };

    image.src = objectUrl;
  };

  const changeZoom = (value: number) => {
    const nextZoom = Math.max(1, Math.min(3, value));
    setZoom(nextZoom);
    setOffset((current) => clampOffset(current, nextZoom));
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

  const handlePointerDown = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointersRef.current.set(
      event.pointerId,
      getPointerPosition(event),
    );

    if (pointersRef.current.size === 1) {
      dragRef.current = {
        x: event.clientX,
        y: event.clientY,
        offsetX: offset.x,
        offsetY: offset.y,
      };
    }

    if (pointersRef.current.size === 2) {
      const [first, second] = Array.from(pointersRef.current.values());

      pinchRef.current = {
        distance: Math.hypot(
          second.x - first.x,
          second.y - first.y,
        ),
        zoom,
        offsetX: offset.x,
        offsetY: offset.y,
      };

      dragRef.current = null;
    }
  };

  const handlePointerMove = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (!pointersRef.current.has(event.pointerId)) return;

    pointersRef.current.set(
      event.pointerId,
      getPointerPosition(event),
    );

    if (pointersRef.current.size === 2 && pinchRef.current) {
      const [first, second] = Array.from(pointersRef.current.values());
      const distance = Math.hypot(
        second.x - first.x,
        second.y - first.y,
      );

      const nextZoom = Math.max(
        1,
        Math.min(
          3,
          (pinchRef.current.zoom * distance) /
            Math.max(1, pinchRef.current.distance),
        ),
      );

      setZoom(nextZoom);
      setOffset(
        clampOffset(
          {
            x: pinchRef.current.offsetX,
            y: pinchRef.current.offsetY,
          },
          nextZoom,
        ),
      );
      return;
    }

    if (dragRef.current) {
      setOffset(
        clampOffset({
          x:
            dragRef.current.offsetX +
            event.clientX -
            dragRef.current.x,
          y:
            dragRef.current.offsetY +
            event.clientY -
            dragRef.current.y,
        }),
      );
    }
  };

  const handlePointerUp = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    pointersRef.current.delete(event.pointerId);
    pinchRef.current = null;

    if (pointersRef.current.size === 1) {
      dragRef.current = {
        x: event.clientX,
        y: event.clientY,
        offsetX: offset.x,
        offsetY: offset.y,
      };
    } else {
      dragRef.current = null;
    }
  };

  const saveCrop = () => {
    const image = imageRef.current;

    if (!image) return;

    if (!userId) {
      showWarning("ไม่พบรหัสบัญชี จึงยังไม่สามารถบันทึกภาพหน้าปกทดสอบได้");
      return;
    }

    try {
      const canvas = document.createElement("canvas");
      canvas.width = OUTPUT_WIDTH;
      canvas.height = OUTPUT_HEIGHT;

      const context = canvas.getContext("2d");

      if (!context) {
        throw new Error("ไม่สามารถประมวลผลรูปภาพได้");
      }

      const sourceX =
        (-offset.x + (drawWidth - STAGE_WIDTH) / 2) / scale;
      const sourceY =
        (-offset.y + (drawHeight - STAGE_HEIGHT) / 2) / scale;
      const sourceWidth = STAGE_WIDTH / scale;
      const sourceHeight = STAGE_HEIGHT / scale;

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
        OUTPUT_WIDTH,
        OUTPUT_HEIGHT,
      );

      const croppedImage = canvas.toDataURL("image/webp", 0.9);

      saveProfileCoverPreview(userId, croppedImage);
      closeEditor();
      showSuccess("บันทึกภาพหน้าปกทดสอบในเบราว์เซอร์แล้ว");
    } catch {
      setError("ไม่สามารถบันทึกภาพหน้าปกได้ กรุณาลองเลือกรูปที่มีขนาดเล็กลง");
      showPopupError("ไม่สามารถบันทึกภาพหน้าปกทดสอบใน Browser Storage ได้");
    }
  };

  return (
    <>
      <section className="vq-profile-cover" aria-label="ภาพหน้าปกครีเอเตอร์">
        <div className="vq-profile-cover-preview">
          {coverImage ? (
            <img src={coverImage} alt="ภาพหน้าปกครีเอเตอร์" />
          ) : (
            <div className="vq-profile-cover-placeholder">
              <span className="vq-profile-cover-placeholder-title">
                CREATOR COVER
              </span>
              <span className="vq-profile-cover-placeholder-description">
                เพิ่มภาพหน้าปกเพื่อแสดงเอกลักษณ์ของคุณ
              </span>
            </div>
          )}

          <button
            className="vq-profile-cover-edit"
            type="button"
            onClick={() => inputRef.current?.click()}
          >
            {coverImage ? "เปลี่ยนภาพหน้าปก" : "เพิ่มภาพหน้าปก"}
          </button>
        </div>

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

        {error && !isEditorOpen ? (
          <p className="vq-profile-image-error" role="alert">
            {error}
          </p>
        ) : null}

        {isLocalOnly ? (
          <span className="vq-profile-image-local-note">
            ภาพหน้าปกบันทึกทดสอบไว้ในเบราว์เซอร์แล้ว
          </span>
        ) : (
          <span className="vq-profile-cover-note">
            ภาพหน้าปกจะแสดงบนหน้า Creator Profile และหน้าโดเนท
          </span>
        )}
      </section>

      {isEditorOpen && source ? (
        <div
          className="vq-profile-editor-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeEditor();
            }
          }}
        >
          <section
            className="vq-profile-editor"
            role="dialog"
            aria-modal="true"
            aria-labelledby="vq-profile-cover-editor-title"
          >
            <header className="vq-profile-editor-header">
              <div>
                <p className="vq-profile-section-kicker">COVER IMAGE</p>
                <h2 id="vq-profile-cover-editor-title">
                  ปรับแต่งภาพหน้าปก
                </h2>
                <p>
                  ลากภาพเพื่อจัดตำแหน่ง และซูมให้ได้องค์ประกอบที่ต้องการ
                </p>
              </div>

              <button
                className="vq-profile-editor-close"
                type="button"
                onClick={closeEditor}
                aria-label="ปิดหน้าต่าง"
              >
                ×
              </button>
            </header>

            <div className="vq-profile-editor-body">
              <div className="vq-profile-editor-stage-column">
                <div
                  className="vq-profile-cover-editor-stage"
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  onWheel={(event) => {
                    event.preventDefault();
                    changeZoom(zoom + (event.deltaY < 0 ? 0.08 : -0.08));
                  }}
                  role="application"
                  aria-label="ลากภาพเพื่อจัดตำแหน่ง ใช้สองนิ้วเพื่อซูม"
                >
                  <img
                    src={source}
                    alt="ตัวอย่างภาพหน้าปกที่กำลังปรับแต่ง"
                    draggable={false}
                    style={{
                      width: drawWidth,
                      height: drawHeight,
                      transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                    }}
                  />
                  <span className="vq-profile-cover-editor-guide" />
                </div>

                <p className="vq-profile-editor-hint">
                  ลากเพื่อเลื่อนภาพ · ใช้ล้อเมาส์หรือสองนิ้วเพื่อซูม
                </p>
              </div>

              <div className="vq-profile-editor-controls">
                <div className="vq-profile-editor-control-heading">
                  <label htmlFor="vq-profile-cover-zoom">
                    ระดับการซูม
                  </label>
                  <strong>{zoom.toFixed(2)}×</strong>
                </div>

                <input
                  id="vq-profile-cover-zoom"
                  className="vq-profile-zoom-slider"
                  type="range"
                  min="1"
                  max="3"
                  step="0.01"
                  value={zoom}
                  onChange={(event) => changeZoom(Number(event.target.value))}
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
                    onClick={resetCrop}
                  >
                    รีเซ็ตตำแหน่ง
                  </button>

                  <div>
                    <button
                      className="vq-profile-editor-cancel"
                      type="button"
                      onClick={closeEditor}
                    >
                      ยกเลิก
                    </button>
                    <button
                      className="vq-profile-editor-apply"
                      type="button"
                      onClick={saveCrop}
                    >
                      บันทึกภาพหน้าปก
                    </button>
                  </div>
                </div>

                <p className="vq-profile-editor-disclaimer">
                  ภาพนี้บันทึกเป็นข้อมูลทดสอบในเบราว์เซอร์เท่านั้น
                  ยังไม่ได้อัปโหลดหรือบันทึกลงบัญชี VEQARI
                </p>
              </div>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
