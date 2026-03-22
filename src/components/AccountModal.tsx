import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { signOut, updateAccount } from "../lib/api";
import type { AuthUser } from "../types";

export function AccountModal({ user, onClose }: { user: AuthUser; onClose: () => void }) {
	const router = useRouter();

	const [email, setEmail] = useState(user.email);
	const [emailMsg, setEmailMsg] = useState("");

	const [currentPassword, setCurrentPassword] = useState("");
	const [newPassword, setNewPassword] = useState("");
	const [confirmPassword, setConfirmPassword] = useState("");
	const [passwordMsg, setPasswordMsg] = useState("");

	const handleEmailSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setEmailMsg("");
		try {
			await updateAccount({ email });
			setEmailMsg("Email updated");
			await router.invalidate();
		} catch (err) {
			setEmailMsg(err instanceof Error ? err.message : "Update failed");
		}
	};

	const handlePasswordSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setPasswordMsg("");
		if (newPassword !== confirmPassword) {
			setPasswordMsg("Passwords do not match");
			return;
		}
		try {
			await updateAccount({ currentPassword, newPassword });
			setPasswordMsg("Password updated");
			setCurrentPassword("");
			setNewPassword("");
			setConfirmPassword("");
		} catch (err) {
			setPasswordMsg(err instanceof Error ? err.message : "Update failed");
		}
	};

	const handleSignOut = async () => {
		await signOut();
		router.navigate({ to: "/signin" });
	};

	return (
		<div className="modal-backdrop" onClick={onClose}>
			<div className="modal" onClick={(e) => e.stopPropagation()}>
				<div className="modal-header">
					<h2 className="modal-title">Account</h2>
					<button className="modal-close" onClick={onClose}>&times;</button>
				</div>

				<div className="modal-body">
					<form className="auth-form" onSubmit={handleEmailSubmit}>
						<h3 className="auth-section-title">Email</h3>
						{emailMsg && <p className="auth-error">{emailMsg}</p>}
						<label className="auth-field">
							<span className="auth-label">Email address</span>
							<input
								className="auth-input"
								type="email"
								value={email}
								onChange={(e) => setEmail(e.target.value)}
								required
							/>
						</label>
						<button className="auth-button" type="submit">Update email</button>
					</form>

					<form className="auth-form" onSubmit={handlePasswordSubmit}>
						<h3 className="auth-section-title">Change password</h3>
						{passwordMsg && <p className="auth-error">{passwordMsg}</p>}
						<label className="auth-field">
							<span className="auth-label">Current password</span>
							<input
								className="auth-input"
								type="password"
								value={currentPassword}
								onChange={(e) => setCurrentPassword(e.target.value)}
								required
							/>
						</label>
						<label className="auth-field">
							<span className="auth-label">New password</span>
							<input
								className="auth-input"
								type="password"
								value={newPassword}
								onChange={(e) => setNewPassword(e.target.value)}
								minLength={8}
								required
							/>
						</label>
						<label className="auth-field">
							<span className="auth-label">Confirm new password</span>
							<input
								className="auth-input"
								type="password"
								value={confirmPassword}
								onChange={(e) => setConfirmPassword(e.target.value)}
								minLength={8}
								required
							/>
						</label>
						<button className="auth-button" type="submit">Change password</button>
					</form>

					<button className="auth-button auth-signout" onClick={handleSignOut}>
						Sign out
					</button>
				</div>
			</div>
		</div>
	);
}
