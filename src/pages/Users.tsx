import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useRoles } from '@/contexts/RolesContext';
import { useOrganization } from '@/contexts/OrganizationContext';
import { hasPermission } from '@/lib/auth/permissions';
import { Navigation } from '@/components/Navigation';
import { MemberList } from '@/components/users/MemberList';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';

export default function Users() {
  const navigate = useNavigate();
  const { user, isLoading } = useAuth();
  const { getUserRole } = useRoles();
  const { currentOrg, isLoaded } = useOrganization();
  // Looked up here, not through usePermission, which only catches up a render later:
  // opening this page directly would send an admin away.
  const role = user && currentOrg && getUserRole(user.id, currentOrg.id);
  const canManage = hasPermission(role, 'canManageUsers');

  useEffect(() => {
    if (isLoading) return;
    if (!user) navigate('/auth');
    else if (!isLoaded) return;
    else if (!currentOrg) navigate('/organizations');
    else if (!canManage) navigate('/dashboard');
  }, [user, isLoading, isLoaded, currentOrg, canManage, navigate]);

  if (!user || !currentOrg || !canManage) {
    return null;
  }

  return (
    <div className="min-h-screen bg-background">
      <Navigation />
      <div className="container mx-auto px-4 py-8">
        <div className="mb-6">
          <Button variant="ghost" onClick={() => navigate('/dashboard')} className="mb-4">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Dashboard
          </Button>
          <h1 className="text-3xl font-bold text-foreground">User Management</h1>
          <p className="text-muted-foreground mt-1">
            Manage users and their roles for {currentOrg.name}
          </p>
        </div>
        <MemberList organization={currentOrg} />
      </div>
    </div>
  );
}
