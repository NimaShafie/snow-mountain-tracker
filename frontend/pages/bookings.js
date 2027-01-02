import { useAuth } from '../context/AuthContext';
import { useRouter } from 'next/router';
import { useEffect } from 'react';
import Seo from '../components/Seo';

const Bookings = () => {
  const { user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!user) router.push('/');
  }, [user]);

  return (
    <>
      <Seo title="My Bookings" path="/bookings" noindex />
      <div>{user ? 'Your bookings...' : 'Redirecting...'}</div>
    </>
  );
};

export default Bookings;
