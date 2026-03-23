import { useState } from "react";

export function EditChordsModal({
	chords,
	onSave,
	onClose,
}: {
	chords: string;
	onSave: (chords: string) => Promise<void>;
	onClose: () => void;
}) {
	const [value, setValue] = useState(chords);
	const [saving, setSaving] = useState(false);

	const handleSave = async () => {
		setSaving(true);
		try {
			await onSave(value);
		} finally {
			setSaving(false);
		}
	};

	return (
		<div className="modal-backdrop" onClick={onClose}>
			<div className="modal edit-chords-modal" onClick={(e) => e.stopPropagation()}>
				<div className="modal-header">
					<h2 className="modal-title">Edit Chords</h2>
					<button className="modal-close" onClick={onClose}>&times;</button>
				</div>
				<div className="modal-body">
					<textarea
						className="edit-chords-textarea"
						value={value}
						onChange={(e) => setValue(e.target.value)}
						spellCheck={false}
					/>
					<div className="edit-chords-actions">
						<button className="edit-chords-btn cancel" onClick={onClose} disabled={saving}>
							Cancel
						</button>
						<button className="edit-chords-btn save" onClick={handleSave} disabled={saving}>
							{saving ? "Saving..." : "Save"}
						</button>
					</div>
				</div>
			</div>
		</div>
	);
}
