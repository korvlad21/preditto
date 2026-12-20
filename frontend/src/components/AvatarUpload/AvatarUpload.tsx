import type { ParseKeys } from 'i18next'
import { Trans, useTranslation } from 'react-i18next'
import {
  useEffect,
  useId,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
} from 'react'
import { CloseIcon, PlusIcon, UserIcon } from '../Icons/Icons.tsx'
import './AvatarUpload.css'

const PROFILE_TYPES = ['image/png', 'image/jpeg']
const PREVIEW_TYPES = [...PROFILE_TYPES, 'image/webp']
const MAX_SIZE = 5 * 1024 * 1024

type AvatarUploadProps = {
  mode?: 'profile' | 'preview'
  onChecking?: (checking: boolean) => void
  // Called with the chosen file, or null when the avatar (new or initial) is removed.
  onChange: (file: File | null) => void
  // Existing avatar shown until it is replaced or removed (profile editing).
  initialUrl?: string | null
}

async function checkImage(url: string): Promise<ParseKeys | ''> {
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    if (image.naturalWidth > 4096 || image.naturalHeight > 4096) {
      return 'avatar.dimensions'
    }
    return ''
  } catch {
    return 'avatar.read'
  }
}

function AvatarUpload({ mode = 'preview', onChecking, onChange, initialUrl = null }: AvatarUploadProps) {
  const { t } = useTranslation()
  const acceptedTypes = mode === 'profile' ? PROFILE_TYPES : PREVIEW_TYPES
  const selection = useRef(0)
  const [previewUrl, setPreviewUrl] = useState<string | null>(initialUrl)
  const [error, setError] = useState<ParseKeys | ''>('')
  const [isDragOver, setIsDragOver] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const tileRef = useRef<HTMLDivElement>(null)
  const previewUrlRef = useRef<string | null>(null)
  const errorId = useId()

  // Revoke the last preview URL on unmount.
  useEffect(() => () => {
    selection.current++
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
  }, [])

  const replacePreview = (file: File | null, url: string | null) => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
    previewUrlRef.current = url
    setPreviewUrl(url)
    onChange(file)
  }

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    const id = ++selection.current
    if (!acceptedTypes.includes(file.type) || file.size > MAX_SIZE) {
      onChecking?.(false)
      const formats = mode === 'profile' ? 'avatar.formats' : 'avatar.previewFormats'
      setError(file.size > MAX_SIZE ? 'avatar.size' : formats)
      return
    }
    setError('')
    const url = URL.createObjectURL(file)
    if (mode === 'profile') {
      onChecking?.(true)
      const message = await checkImage(url)
      // Keep the previous preview if validation fails or a newer selection wins.
      if (selection.current !== id) {
        URL.revokeObjectURL(url)
        return
      }
      onChecking?.(false)
      if (message) {
        URL.revokeObjectURL(url)
        setError(message)
        return
      }
    }
    replacePreview(file, url)
  }

  const openPicker = () => inputRef.current?.click()

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      openPicker()
    }
  }

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDragOver(true)
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDragOver(false)
    handleFile(event.dataTransfer.files[0])
  }

  const handleRemove = () => {
    selection.current++
    onChecking?.(false)
    replacePreview(null, null)
    setError('')
    tileRef.current?.focus()
  }

  const tileClassName = [
    'avatar-upload__tile',
    isDragOver && 'is-dragover',
    previewUrl && 'has-preview',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className="avatar-upload">
      <div className="avatar-upload__frame">
        <div
          ref={tileRef}
          className={tileClassName}
          role="button"
          tabIndex={0}
          aria-label={previewUrl ? t('avatar.replace') : t('avatar.upload')}
          aria-describedby={error ? errorId : undefined}
          onClick={openPicker}
          onKeyDown={handleKeyDown}
          onDragOver={handleDragOver}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
        >
          {previewUrl ? (
            <img
              className="avatar-upload__preview"
              src={previewUrl}
              alt=""
              referrerPolicy="no-referrer"
              // An unusable initial URL (e.g. not an image) falls back to the upload tile.
              onError={() => {
                if (previewUrl === initialUrl) setPreviewUrl(null)
              }}
            />
          ) : (
            <>
              <span className="avatar-upload__circle" aria-hidden="true">
                <UserIcon />
                <span className="avatar-upload__badge">
                  <PlusIcon />
                </span>
              </span>
              <span className="avatar-upload__title">{t('avatar.upload')}</span>
              <span className="avatar-upload__hint">
                <Trans t={t} i18nKey="avatar.hint" components={{ browse: <span /> }} />
              </span>
            </>
          )}
        </div>
        {previewUrl && (
          <button
            type="button"
            className="avatar-upload__remove"
            aria-label={t('avatar.remove')}
            onClick={handleRemove}
          >
            <CloseIcon />
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={acceptedTypes.join(',')}
        hidden
        tabIndex={-1}
        onChange={(event) => {
          handleFile(event.target.files?.[0])
          // Allow re-selecting the same file after removal.
          event.target.value = ''
        }}
      />
      {error && (
        <p className="form-error" id={errorId} role="alert">
          {t(error)}
        </p>
      )}
    </div>
  )
}

export default AvatarUpload
