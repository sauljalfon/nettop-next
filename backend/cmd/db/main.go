package main

import (
	"bufio"
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"log"
	"os"
	"strings"
	"time"

	"golang.org/x/term"
	"nettop.local/backend/internal/acceptance"
	"nettop.local/backend/internal/dotenv"
	"nettop.local/backend/internal/identity"
	"nettop.local/backend/internal/persistence"
	"nettop.local/backend/internal/scalefixture"
)

const usage = "usage: go run ./cmd/db migrate | init | seed [-fixture acceptance|campus|empty] | create-admin -username <u> -name <display name>"

// usage: go run ./cmd/db migrate | init | seed [-fixture …] | create-admin -username <u> -name <display name>
//
// A new database is started with migrate, then init: init creates the empty
// installed root (no networks, sites or anything else) when there is none and
// otherwise prints "already initialized" and changes nothing, so a deployment
// can run both on every rollout. seed is development data only and refuses an
// initialized database. seed refuses a database that already holds data. The campus fixture is the
// generated scale campus (internal/scalefixture): development data for size
// checks only, never for a shared or real database. The default stays the
// acceptance fixture.
//
// create-admin adds an active Admin who chose their own password (D60,
// answer 2): it asks for the password twice without echo (from a pipe it
// reads two lines), and writes the audit entry as the server command. It is
// how the first Admin is made; an Admin made later this way is audited too.
func main() {
	if len(os.Args) < 2 || (os.Args[1] != "migrate" && os.Args[1] != "init" && os.Args[1] != "seed" && os.Args[1] != "create-admin") {
		log.Fatal(usage)
	}
	command := os.Args[1]
	flags := flag.NewFlagSet(command, flag.ExitOnError)
	fixture := flags.String("fixture", "acceptance", "seed only: acceptance, campus (generated scale fixture, development only) or empty (the three campus networks and nothing else, for the data-entry rehearsal)")
	username := flags.String("username", "", "create-admin only: what they type to sign in (3–64 characters a–z, digits, dots, dashes and underscores)")
	displayName := flags.String("name", "", "create-admin only: the display name, e.g. \"Ruth Katz\"")
	if err := flags.Parse(os.Args[2:]); err != nil {
		log.Fatal(err)
	}
	if command == "create-admin" {
		if *username == "" || *displayName == "" || flags.NArg() > 0 || isSet(flags, "fixture") {
			log.Fatal(usage)
		}
	} else if (command != "seed" && flags.NFlag() > 0) || (command == "seed" && (isSet(flags, "username") || isSet(flags, "name"))) {
		log.Fatalf("%s: %s", command, usage)
	}
	if *fixture != "acceptance" && *fixture != "campus" && *fixture != "empty" {
		log.Fatalf("unknown fixture %q: use acceptance, campus or empty", *fixture)
	}
	if _, err := dotenv.Load(); err != nil {
		log.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()
	s, err := persistence.Open(ctx, os.Getenv("DATABASE_URL"))
	if err != nil {
		log.Fatal(err)
	}
	defer s.Close()
	switch {
	case command == "create-admin":
		err = createAdmin(ctx, s, *username, *displayName)
	case command == "init":
		var created bool
		if created, err = s.Init(ctx); err == nil && !created {
			log.Print("already initialized")
			return
		}
	case command == "migrate":
		err = s.Migrate(ctx)
	case *fixture == "campus":
		err = s.Seed(ctx, scalefixture.Campus())
	case *fixture == "empty":
		err = s.Seed(ctx, scalefixture.Empty())
	default:
		err = s.Seed(ctx, acceptance.Installed())
	}
	if err != nil {
		log.Fatal(err)
	}
	log.Printf("%s completed", command)
}

func isSet(flags *flag.FlagSet, name string) bool {
	set := false
	flags.Visit(func(f *flag.Flag) { set = set || f.Name == name })
	return set
}

// createAdmin asks for the password twice and creates the Admin.
func createAdmin(ctx context.Context, s *persistence.Store, username, displayName string) error {
	name, err := identity.NormalizeUsername(username)
	if err != nil {
		return err
	}
	password, err := askPassword(os.Stdin, os.Stderr)
	if err != nil {
		return err
	}
	if err := identity.CheckPassword(password); err != nil {
		var short *identity.PasswordShortError
		if errors.As(err, &short) {
			return fmt.Errorf("the password has %d characters: at least %d", short.Count, identity.MinPasswordChars)
		}
		return fmt.Errorf("the password is too long: at most %d bytes (fewer characters in Hebrew)", identity.MaxPasswordBytes)
	}
	u, err := s.CreateAdmin(ctx, name, displayName, password)
	if err != nil {
		return err
	}
	log.Printf("created the Admin %s (%s)", u.Username, u.DisplayName)
	return nil
}

// askPassword reads the password twice: without echo from a terminal, or two
// lines from a pipe.
func askPassword(in *os.File, prompt io.Writer) (string, error) {
	var first, second string
	if fd := int(in.Fd()); term.IsTerminal(fd) {
		for i, dst := range []*string{&first, &second} {
			fmt.Fprint(prompt, [...]string{"Password: ", "Repeat it: "}[i])
			b, err := term.ReadPassword(fd)
			fmt.Fprintln(prompt)
			if err != nil {
				return "", err
			}
			*dst = string(b)
		}
	} else {
		lines := bufio.NewScanner(in)
		for _, dst := range []*string{&first, &second} {
			if !lines.Scan() {
				return "", errors.New("give the password on two lines")
			}
			*dst = strings.TrimRight(lines.Text(), "\r")
		}
	}
	if first != second {
		return "", errors.New("the two passwords differ")
	}
	return first, nil
}
