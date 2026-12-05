'use client';

import {
  AppBar, Box, Collapse, Divider, Drawer, IconButton,
  List, ListItem, ListItemButton,
  ListItemText, Toolbar, Typography,
} from "@mui/material";
import { useContext, useState } from "react";
import MenuIcon from '@mui/icons-material/Menu';
import LogoutIcon from '@mui/icons-material/Logout';
import PasswordIcon from '@mui/icons-material/Password';
import ExpandLess from '@mui/icons-material/ExpandLess';
import ExpandMore from '@mui/icons-material/ExpandMore';
import { jwtDecode } from "jwt-decode";
import { AuthContext } from "../AuthProvider";
import { deleteJwtCookiesAction } from "@/actions/deleteJwtCookieAction";
import { useToast } from "@/components/ui/Toasts";
import { useRouter } from "next/navigation";
import { openLinkOnPlainClick, useOpenLink } from "@/utils/useOpenLink";
import { usePermissions } from "@/utils/usePermissions";
import ChangePasswordDialog from "@/components/users/ChangePasswordDialog";
import { permittedModules } from "./menuLinks";

const drawerWidth = 240;

function useLogout() {
  const { csrfFetch } = useContext(AuthContext);
  const router = useRouter();
  const showToast = useToast();
  return async () => {
    // Ends the session on the server (its refresh tokens stop working) and clears the auth cookies
    let loggedOut = false;
    try {
      const res = await csrfFetch('/api/login/logout', {
        method: 'POST',
        credentials: 'include',
      });
      loggedOut = res.ok;
    } catch {
      loggedOut = false;
    }
    if (!loggedOut) {
      // Backend unreachable or request rejected: at least remove the cookies from this browser
      try {
        await deleteJwtCookiesAction();
      } catch {
        // The site itself is unreachable (no connection): the user is still signed in here, and should know it
        showToast('تسجيل الخروج', 'تعذّر تسجيل الخروج: تحقق من الاتصال وحاول مرة أخرى');
        return;
      }
    }
    router.push('/login');
  };
}

function useUsername() {
  const { accessToken } = useContext(AuthContext);
  const { sub: username } = accessToken ? jwtDecode(accessToken) : {};
  return username;
}

export default function DrawerForm({ children, backgroundColor }) {
  const username = useUsername();
  const logout = useLogout();
  const openLink = useOpenLink();
  const permissions = usePermissions();
  // Only what the user may open; nothing until their permissions have loaded
  const modules = permittedModules(permissions.has);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  // The modules shown open, by title: all closed at first; the drawer stays mounted, so they stay as the user left them
  const [openModules, setOpenModules] = useState(() => new Set());

  const toggleModule = (title) => {
    setOpenModules((current) => {
      const next = new Set(current);
      if (next.has(title)) {
        next.delete(title);
      } else {
        next.add(title);
      }
      return next;
    });
  };

  const handleDrawerClose = () => {
    setIsClosing(true);
    setMobileOpen(false);
  };

  const handleDrawerTransitionEnd = () => {
    setIsClosing(false);
  };

  const handleDrawerToggle = () => {
    if (!isClosing) {
      setMobileOpen(!mobileOpen);
    }
  };

  const drawer = (
    <div>
      <Toolbar variant="dense">
        <IconButton
          color="inherit"
          aria-label="log out"
          edge="start"
          onClick={logout}
          sx={{ mr: 2 }}
        >
          <LogoutIcon />
        </IconButton>
        <Typography variant="h6" noWrap component="div" sx={{ flex: 1 }}>
          {username}
        </Typography>
        <IconButton color="inherit" aria-label="تغيير كلمة المرور" title="تغيير كلمة المرور"
          onClick={() => setChangingPassword(true)}>
          <PasswordIcon />
        </IconButton>
      </Toolbar>
      <Divider />
      <List>
        {modules.map(({ title, links }) => {
          const isOpen = openModules.has(title);
          return <Box key={title}>
            <ListItemButton onClick={() => toggleModule(title)} aria-expanded={isOpen}>
              <ListItemText primary={title} slotProps={{ primary: { sx: { fontWeight: 'bold' } } }} />
              {isOpen ? <ExpandLess /> : <ExpandMore />}
            </ListItemButton>
            <Collapse in={isOpen} timeout="auto">
              <List disablePadding>
                {links.map(({ text, url }) => (
                  // Opens like the report grid's links: a dashboard window or a new tab (see useOpenLink)
                  <ListItem key={url} disablePadding>
                    <ListItemButton
                      component="a"
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      sx={{ pl: 4 }}
                      onClick={(event) => {
                        openLinkOnPlainClick(event, openLink, url, text);
                        // Opened as a window: out of the drawer's way, so it's seen (a new tab leaves the drawer open)
                        if (event.defaultPrevented) {
                          handleDrawerClose();
                        }
                      }}
                    >
                      <ListItemText primary={text} />
                    </ListItemButton>
                  </ListItem>
                ))}
              </List>
            </Collapse>
          </Box>;
        })}
      </List>
    </div>
  );

  return (
    <Box sx={{ display: 'flex' }}>
      <AppBar
        position="fixed"
      >
        <Toolbar variant="dense">
          <IconButton
            color="inherit"
            aria-label="open drawer"
            edge="start"
            onClick={handleDrawerToggle}
            sx={{ mr: 2 }}
          >
            <MenuIcon />
          </IconButton>
          <Typography variant="h6" noWrap component="div">
            ERP
          </Typography>
        </Toolbar>
      </AppBar>
      <Box
        component="nav"
        sx={{ flexShrink: { sm: 0 } }}
        aria-label="menu items"
      >
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onTransitionEnd={handleDrawerTransitionEnd}
          onClose={handleDrawerClose}
          sx={{
            display: 'block',
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: drawerWidth },
          }}
          slotProps={{
            root: {
              keepMounted: true, // Better open performance on mobile.
            },
          }}
        >
          {drawer}
        </Drawer>
      </Box>
      <ChangePasswordDialog open={changingPassword} onClose={() => setChangingPassword(false)} />
      <Box
        component="main"
        sx={{ flexGrow: 1, height: '100vh', overflow: 'auto', bgcolor: backgroundColor ?? null }}
      >
        <Toolbar variant="dense" />
        {children}
      </Box>
    </Box>
  );
}
