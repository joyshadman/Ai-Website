import { UserButton } from "@daveyplate/better-auth-ui"
import { AuthUI } from "@/provider"

/** The navbar account menu, loaded only for signed in visitors (spec 0021 AC-11). */
export default function AccountButton() {
  return (
    <AuthUI>
      <UserButton size="icon" />
    </AuthUI>
  )
}
